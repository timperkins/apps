import './style.css';
import { Game, Input, SaveData, MAX_HEROES } from './game';
import { drawMinimap, render } from './draw';
import { screenDirToWorld, copLevel } from './iso';
import { ARMY_WEAPONS, BUY_PRICE, CALL_COOLDOWN, HELP_FOR_BOOST, RANK_ARMY, RANK_LIKED, RANK_SHIRT, RANK_SPY, RANK_SUIT, RENT_PRICE, RENT_SECONDS, SHOP_ITEMS } from './data';
import { isMuted, setMuted, sfx, unlockAudio } from './audio';
import qrcode from 'qrcode-generator';
import { CODE_LENGTH, GuestNet, HostNet, joinRoom, normalizeCode, openRoom } from './net';
import { gameStarted } from './lab';

const SAVE_KEY = 'od-save-v1';
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

function loadSave(): SaveData | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    return raw ? (JSON.parse(raw) as SaveData) : null;
  } catch {
    return null;
  }
}
function writeSave(g: Game) {
  if (guest) return; // the friend's phone keeps its own save
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(g.save()));
  } catch {
    /* storage may be blocked */
  }
}

// ---------- canvas ----------
const canvas = $<HTMLCanvasElement>('c');
const ctx = canvas.getContext('2d')!;
let W = 0;
let H = 0;
let dpr = 1;
let zoom = 1;
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  zoom = Math.max(0.6, Math.min(1.25, Math.min(W, H) / 560));
}
window.addEventListener('resize', resize);
resize();

// ---------- input ----------
const keys = new Set<string>();
let punchPressed = false;
let fireHeld = false;
let jumpPressed = false;
let usePressed = false;
let stick = { x: 0, y: 0, active: false, id: -1 };
const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
if (isTouch) document.body.classList.add('touchy');

/** Shift+H catches one stealer; a number right after catches that many in all. */
let hackWin = { n: 0, until: 0 };
let sDown = 0;

window.addEventListener('keydown', (e) => {
  if (e.repeat) {
    if (e.key.startsWith('Arrow')) e.preventDefault();
    return;
  }
  const k = e.key.toLowerCase();
  // Tim's page: press R and U together to see the rules (the phone's Rules tab).
  const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
  if (!typing && ((k === 'r' && keys.has('u')) || (k === 'u' && keys.has('r')))) toggleRules();
  if (!typing && game) {
    // secret hack: Shift+H, or Shift+H then 1, 2, 3, 4...
    if (k === 'h' && e.shiftKey) {
      doHack(1);
      hackWin = { n: 1, until: performance.now() + 2000 };
    }
    const digit = /^(Digit|Numpad)(\d)$/.exec(e.code);
    if (digit && performance.now() < hackWin.until) {
      const want = Number(digit[2]) || 10;
      if (want > hackWin.n) doHack(want - hackWin.n);
      hackWin = { n: Math.max(hackWin.n, want), until: performance.now() + 1200 };
    }
    if (k === 's') sDown = performance.now();
    if (k === 'q') cycleWeapon();
  }
  keys.add(k);
  if (k === 'shift') punchPressed = true;
  if (k === 'e' || k === 'enter') usePressed = true;
  if (k === ' ') jumpPressed = true;
  if (k === 'p' || k === 'm' || k === 'tab') {
    e.preventDefault();
    if (game) togglePhone();
  }
  if (k === 'escape') closeModals();
  if (k.startsWith('arrow') || k === ' ') e.preventDefault();
  unlockAudio();
});
window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  keys.delete(k);
  // a quick tap of S calls backup when you're a cop or a soldier (holding S still walks)
  if (k === 's' && game && performance.now() - sDown < 230 && game.onDuty) doBackup();
});
window.addEventListener('blur', () => keys.clear());

const stickEl = $('stick');
const knob = $('knob');
function stickMove(cx: number, cy: number) {
  const r = stickEl.getBoundingClientRect();
  const ox = r.left + r.width / 2;
  const oy = r.top + r.height / 2;
  let dx = cx - ox;
  let dy = cy - oy;
  const max = r.width / 2;
  const len = Math.hypot(dx, dy);
  if (len > max) {
    dx = (dx / len) * max;
    dy = (dy / len) * max;
  }
  stick.x = dx / max;
  stick.y = dy / max;
  knob.style.transform = `translate(${dx}px, ${dy}px)`;
}
// The joystick follows any touch on the left half of the screen.
window.addEventListener(
  'touchstart',
  (e) => {
    unlockAudio();
    for (const t of Array.from(e.changedTouches)) {
      if (!stick.active && t.clientX < W * 0.5 && !(t.target as HTMLElement).closest('button, .modal, #start')) {
        stick.active = true;
        stick.id = t.identifier;
        stickMove(t.clientX, t.clientY);
      }
    }
  },
  { passive: true },
);
window.addEventListener(
  'touchmove',
  (e) => {
    for (const t of Array.from(e.changedTouches)) if (t.identifier === stick.id) stickMove(t.clientX, t.clientY);
  },
  { passive: true },
);
const endTouch = (e: TouchEvent) => {
  for (const t of Array.from(e.changedTouches))
    if (t.identifier === stick.id) {
      stick = { x: 0, y: 0, active: false, id: -1 };
      knob.style.transform = '';
    }
};
window.addEventListener('touchend', endTouch);
window.addEventListener('touchcancel', endTouch);

function tapButton(el: HTMLElement, fn: () => void) {
  el.addEventListener('touchstart', (e) => {
    e.preventDefault();
    unlockAudio();
    fn();
  });
  el.addEventListener('mousedown', (e) => {
    e.preventDefault();
    unlockAudio();
    fn();
  });
}
tapButton($('punchBtn'), () => (punchPressed = true));
tapButton($('jumpBtn'), () => (jumpPressed = true));
{
  const fb = $('fireBtn');
  const on = (e: Event) => {
    e.preventDefault();
    unlockAudio();
    fireHeld = true;
  };
  const off = () => (fireHeld = false);
  fb.addEventListener('touchstart', on);
  fb.addEventListener('mousedown', on);
  fb.addEventListener('touchend', off);
  fb.addEventListener('touchcancel', off);
  window.addEventListener('mouseup', off);
}
tapButton($('useBtn'), () => (usePressed = true));
tapButton($('callBtn'), () => doBackup());
tapButton($('swapBtn'), () => cycleWeapon());

function doHack(n: number) {
  if (!game) return;
  if (guest) guest.action('hack', String(n));
  else game.hack(n);
}
function doBackup() {
  if (!game) return;
  if (guest) guest.action('backup');
  else game.callBackup();
}
function setWeapon(id: string) {
  if (!game) return;
  if (guest) guest.action('weapon', id);
  else game.setWeapon(id);
}
function cycleWeapon() {
  if (!game || !game.inArmy) return;
  const i = ARMY_WEAPONS.findIndex((a) => a.id === game!.cur.weapon);
  setWeapon(ARMY_WEAPONS[(i + 1) % ARMY_WEAPONS.length].id);
}
tapButton($('phoneBtn'), () => togglePhone());
tapButton($('muteBtn'), () => {
  setMuted(!isMuted());
  $('muteBtn').textContent = isMuted() ? '🔇' : '🔊';
});

function readInput(): Input {
  let dx = 0;
  let dy = 0;
  if (keys.has('arrowleft') || keys.has('a')) dx -= 1;
  if (keys.has('arrowright') || keys.has('d')) dx += 1;
  if (keys.has('arrowup') || keys.has('w')) dy -= 1;
  if (keys.has('arrowdown') || keys.has('s')) dy += 1;
  let mag = dx || dy ? 1 : 0;
  if (stick.active && Math.hypot(stick.x, stick.y) > 0.15) {
    dx = stick.x;
    dy = stick.y;
    mag = Math.min(1, Math.hypot(dx, dy) * 1.2);
  }
  const w = screenDirToWorld(dx, dy);
  const inp: Input = { mx: w.x, my: w.y, mag, punch: punchPressed, fire: fireHeld || keys.has('f'), jump: jumpPressed, use: usePressed };
  punchPressed = false;
  jumpPressed = false;
  usePressed = false;
  return inp;
}

// ---------- game ----------
let game: Game | null = null;
let host: HostNet | null = null;
let guest: GuestNet | null = null;

function startGame(fresh: boolean) {
  if (fresh) {
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch {
      /* ignore */
    }
  }
  game = new Game(fresh ? null : loadSave());
  gameStarted();
  const g = game;
  g.onSave = () => writeSave(g);
  (window as unknown as { od: Game }).od = g; // handy for debugging in the console
  $('start').hidden = true;
  $('hud').hidden = false;
  unlockAudio();
  sfx('cash');
}

if (loadSave()) {
  $('playBtn').textContent = 'Keep playing';
  $('newBtn').hidden = false;
}
$('playBtn').addEventListener('click', () => startGame(false));
$('newBtn').addEventListener('click', () => {
  if ($('newBtn').dataset.sure) startGame(true);
  else {
    $('newBtn').dataset.sure = '1';
    $('newBtn').textContent = 'Tap again to wipe your save';
  }
});

// ---------- playing with friends (up to 4) ----------
const friendBody = $('friendBody');

function joinUrl(code: string) {
  const url = new URL(location.href);
  const peerhost = new URLSearchParams(location.search).get('peerhost');
  url.search = `?join=${code}${peerhost ? `&peerhost=${peerhost}` : ''}`;
  url.hash = '';
  return url.toString();
}

function showHostPanel() {
  $('friend').hidden = false;
  const n = host?.friends ?? 0;
  const together = `<p style="font-size:20px">✅ <b>${n + 1} of ${MAX_HEROES} players are in!</b></p><p>You share the money, the stars and the shop stuff. Player 2 wears a red shirt, player 3 green and player 4 yellow.</p>`;
  if (host && n >= MAX_HEROES - 1) {
    friendBody.innerHTML = `${together}<button class="pill green" data-close-friend>Back to the game</button>`;
  } else if (host) {
    const code = host.room.code;
    const qr = qrcode(0, 'M');
    qr.addData(joinUrl(code));
    qr.make();
    friendBody.innerHTML = `${n ? together : ''}<p>${n ? 'Another friend can come too. On their phone' : 'Up to 3 friends can join. On their phone'}, open the camera and scan this:</p>
      <div class="qr">${qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true })}</div>
      <p>Or open <b>${location.host}</b>, tap <b>Join a friend's game</b> and type:</p>
      <div class="joinCode">${code}</div>
      <p class="friendStatus">${n ? '' : 'Waiting for your friends...'}</p>
      <button class="pill ${n ? 'green' : ''}" data-close-friend>${n ? 'Back to the game' : 'Play while I wait'}</button>`;
  } else {
    friendBody.innerHTML = `<p class="friendStatus">Getting a code...</p>`;
  }
  friendBody.querySelectorAll('[data-close-friend]').forEach((b) => b.addEventListener('click', () => ($('friend').hidden = true)));
}

async function hostGame() {
  if (!game) startGame(false);
  showHostPanel();
  if (host) return;
  try {
    const room = await openRoom();
    host = new HostNet(game!, room);
    (window as unknown as { odNet: HostNet }).odNet = host;
    let before = 0;
    host.onChange = () => {
      const came = (host?.friends ?? 0) > before;
      before = host?.friends ?? 0;
      if (came) {
        sfx('cash');
        $('friend').hidden = true;
      }
      if (!$('friend').hidden) showHostPanel();
    };
    if (!$('friend').hidden) showHostPanel();
  } catch (e) {
    friendBody.innerHTML = `<p class="friendStatus bad">Couldn't open your game for friends. Check the internet and try again.</p><button class="pill" id="retryHost">Try again</button>`;
    $('retryHost').addEventListener('click', () => void hostGame());
    console.warn(e);
  }
}

function showJoinPanel(msg = '', bad = false) {
  $('friend').hidden = false;
  friendBody.innerHTML = `<p>Type the code on your friend's phone:</p>
    <input class="codeIn" id="codeIn" inputmode="numeric" maxlength="${CODE_LENGTH}" autocomplete="off" placeholder="${'0'.repeat(CODE_LENGTH)}" />
    <p class="friendStatus ${bad ? 'bad' : ''}">${msg}</p>
    <button class="pill green" id="joinGo">Join</button>`;
  const inp = $<HTMLInputElement>('codeIn');
  const go = () => {
    const code = normalizeCode(inp.value);
    if (code) void joinGame(code);
    else showJoinPanel(`The code has ${CODE_LENGTH} numbers.`, true);
  };
  $('joinGo').addEventListener('click', go);
  inp.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') go();
  });
  inp.addEventListener('input', () => {
    if (normalizeCode(inp.value)) go();
  });
  setTimeout(() => inp.focus(), 50);
}

async function joinGame(code: string) {
  $('friend').hidden = false;
  friendBody.innerHTML = `<p class="friendStatus">Joining game ${code}...</p>`;
  try {
    const link = await joinRoom(code);
    const g = new Game(null);
    game = g;
    guest = new GuestNet(g, link);
    (window as unknown as { odNet: GuestNet }).odNet = guest;
    guest.onReply = (text) => {
      if (text || !g.menu) renderMenu(text);
      else closeModals();
      if (!$('phone').hidden) renderPhone();
    };
    guest.onClose = () => {
      const full = guest?.full;
      game = null;
      guest = null;
      closeModals();
      $('hud').hidden = true;
      $('start').hidden = false;
      showJoinPanel(full ? `That game already has ${MAX_HEROES} players.` : 'Your friend\'s game ended. Join again?', true);
    };
    (window as unknown as { od: Game }).od = g;
    $('friend').hidden = true;
    $('start').hidden = true;
    $('hud').hidden = false;
    unlockAudio();
    sfx('cash');
  } catch (e) {
    console.warn(e);
    showJoinPanel(`Couldn't find game ${code}. Check the code, and keep your friend's game open.`, true);
  }
}

$('hostBtn').addEventListener('click', () => void hostGame());
$('joinBtn').addEventListener('click', () => showJoinPanel());
{
  const code = normalizeCode(new URLSearchParams(location.search).get('join') ?? '');
  if (code) void joinGame(code);
}

/** Things the friend's phone asks the host to do. */
function buyItem(id: string): string | null {
  if (guest) {
    guest.action('buy', id);
    return null;
  }
  return game!.buy(id);
}

// ---------- phone ----------
let phoneTab = 'map';
let mapNear = true;
$('mapZoom').addEventListener('click', () => {
  mapNear = !mapNear;
  $('mapZoom').textContent = mapNear ? 'Show whole city' : 'Zoom in on me';
  if (game) drawMinimap($<HTMLCanvasElement>('minimap'), game, mapNear);
});
function togglePhone() {
  if (!game) return;
  const ph = $('phone');
  if (ph.hidden) {
    ph.hidden = false;
    game.menu = null;
    $('menu').hidden = true;
    renderPhone();
  } else ph.hidden = true;
}
/** R + U: open the phone on the Rules tab, or close it if it's already showing. */
function toggleRules() {
  if (!game) return;
  const ph = $('phone');
  if (!ph.hidden && phoneTab === 'help') {
    ph.hidden = true;
    return;
  }
  phoneTab = 'help';
  ph.hidden = false;
  game.menu = null;
  $('menu').hidden = true;
  renderPhone();
}
function closeModals() {
  $('phone').hidden = true;
  $('menu').hidden = true;
  $('friend').hidden = true;
  if (game) game.menu = null;
}
document.querySelectorAll<HTMLElement>('[data-close]').forEach((b) => b.addEventListener('click', closeModals));
document.querySelectorAll<HTMLElement>('.modal').forEach((m) =>
  m.addEventListener('click', (e) => {
    if (e.target === m) closeModals();
  }),
);
document.querySelectorAll<HTMLButtonElement>('.tabs button').forEach((b) =>
  b.addEventListener('click', () => {
    phoneTab = b.dataset.tab!;
    renderPhone();
  }),
);

function fmtTime(s: number) {
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
}

function renderPhone() {
  const g = game!;
  document.querySelectorAll<HTMLButtonElement>('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === phoneTab));
  document.querySelectorAll<HTMLElement>('.tab').forEach((p) => (p.hidden = p.dataset.pane !== phoneTab));
  const pane = document.querySelector<HTMLElement>(`[data-pane="${phoneTab}"]`)!;
  if (phoneTab === 'map') {
    drawMinimap($<HTMLCanvasElement>('minimap'), g, mapNear);
    $('where').textContent = g.scene === g.bank ? "You're inside the Bank." : g.scene === g.jail ? `You're in ${g.jailNo === 2 ? 'Jail 2' : 'the Jail'}. Jump across all ${g.course.length} platforms!` : g.vehicle?.kind === 'ship' ? "You're sailing the ship!" : 'The red dot is you.';
  } else if (phoneTab === 'outfits') {
    const ds = SHOP_ITEMS.filter((i) => i.kind === 'disguise');
    pane.innerHTML =
      `<p style="margin:2px 4px 8px;font-size:13px;opacity:.8">Change outfits when no cop can see you to make the cops lose you.</p>` +
      ds
        .map((d) => {
          const own = g.owned.has(d.id);
          const on = g.wearing === d.id;
          return `<div class="row"><div class="name"><b>${d.name}</b><small>${own ? (on ? 'Wearing it' : 'In your bag') : `Buy at the Shop ($${d.price})`}</small></div>${
            own ? `<button class="pill ${on ? 'red' : 'green'}" data-wear="${d.id}">${on ? 'Take off' : 'Put on'}</button>` : ''
          }</div>`;
        })
        .join('');
    pane.innerHTML += copPane(g);
    pane.querySelectorAll<HTMLButtonElement>('[data-weapon]').forEach((b) =>
      b.addEventListener('click', () => {
        setWeapon(b.dataset.weapon!);
        if (guest) g.cur.weapon = b.dataset.weapon as typeof g.cur.weapon;
        renderPhone();
      }),
    );
    $('callBackup')?.addEventListener('click', () => {
      doBackup();
      closeModals();
    });
    pane.querySelectorAll<HTMLButtonElement>('[data-cop]').forEach((b) =>
      b.addEventListener('click', () => {
        if (guest) return; // the host's phone runs the cop job
        if (b.dataset.cop === 'gear') g.cop.wearGear = !g.cop.wearGear;
        if (b.dataset.cop === 'ride') g.cop.ride = g.cop.ride === 'tank' ? 'army' : 'tank';
        writeSave(g);
        renderPhone();
      }),
    );
    pane.querySelectorAll<HTMLButtonElement>('[data-wear]').forEach((b) =>
      b.addEventListener('click', () => {
        if (guest) guest.action('wear', b.dataset.wear!);
        else g.setOutfit(b.dataset.wear!);
        renderPhone();
      }),
    );
  } else if (phoneTab === 'car') {
    const car = g.myCar && !g.myCar.gone ? g.myCar : null;
    pane.innerHTML = g.ownsCar
      ? `<div class="row"><div class="name"><b>Your sports car</b><small>${car && car.broken === 0 ? 'Parked somewhere (pink square on the map)' : 'Broken. Call a new one!'}</small></div><button class="pill green" id="callCar">Call it</button></div>`
      : `<p style="font-size:14px;margin:6px">You don't own a car yet. Buy one at the <b>Car lot</b> for $${BUY_PRICE}, rent one for $${RENT_PRICE}, or just borrow one from the street...</p>`;
    if (!guest)
      pane.innerHTML += `<div class="row"><div class="name"><b>Play with friends</b><small>${host?.friends ? `${host.friends + 1} of ${MAX_HEROES} players are in` : 'Up to 4 players, each on their own phone'}</small></div><button class="pill" id="inviteBtn">Invite</button></div>`;
    pane.innerHTML += `<div class="row"><div class="name"><b>Stats</b><small>Money $${Math.floor(g.money)} · Played ${fmtTime(g.time)} · Cop level ${copLevel(g.time)}</small></div></div>`;
    $('inviteBtn')?.addEventListener('click', () => {
      $('phone').hidden = true;
      void hostGame();
    });
    $('callCar')?.addEventListener('click', () => {
      if (guest) guest.action('call');
      else g.callMyCar();
      closeModals();
    });
  } else {
    pane.innerHTML = `<div class="help">
      <p class="rules-tip">Press <b>R</b> and <b>U</b> together any time to open or close these rules.</p>
      <p><b>Move</b> with WASD/arrows or the joystick. <b>Punch</b> with Shift or the red button. <b>Jump</b> with Space or the green button. Got the <b>flamethrower</b>? Hold F or the orange button. <b>Use</b> with E or the blue button.</p>
      <p><b>The Bank:</b> buy a screwdriver or wrench at the Shop. Inside, guards chase you if they see you in the back rooms. Open the vent grate in the lobby, crawl through, and climb out by the vault.</p>
      <p><b>Cars:</b> walk up to a car to pick up the driver, put them down and drive away. Buses and cars can bonk you, so watch out!</p>
      <p><b>The ship:</b> walk down the dock, beat the captain, then take the wheel and sail.</p>
      <p><b>Police</b> walk around calmly and only chase you if they see you do something bad (or you bonk one). Robbing the bank or taking the ship always makes them angry.</p>
      <p>Knock out a cop and they drop <b>$50 to $100</b>.</p>
      <p><b>Cops</b> get tired if they chase you too long. Every 10 minutes they get 25% tougher. At 4 stars the army shows up with Greniders, Heaters and Lazors. At 5 stars, tanks!</p>
      <p><b>Lose the cops</b> by staying out of sight, or change your disguise when nobody is looking.</p>
      <p><b>Stealers</b> (the bullies) hurt you and grab some of your money. If a cop sees it, they chase the stealer and send them to <b>jail</b>, and you get your money back. Knock one out yourself to get it back too.</p>
      <p><b>Jailbreak:</b> finish the 10 platform course in the Jail and you break a stealer out. They follow you, fight stealers for you and distract the cops when they chase you. The cops don't get mad at you for it, but they chase the one you broke out. If they catch them, they go to <b>Jail 2</b>, where you only need to jump 4 platforms to break them out again.</p>
      <p><b>Rules:</b> press R and U together any time to open these rules.</p>
      <p><b>Secret hack:</b> press <b>Shift+H</b> to catch a stealer instantly, or Shift+H and then a number (1, 2, 3, 4...) to catch that many.</p>
      <p><b>Backup:</b> on duty, tap <b>S</b> (or the CALL button) to call cops. In the army it calls troops in a truck. They raid the stealers: catch them, knock down their huts and archer towers, and go after any bad guy. If you're the bad guy, you have to beat them!</p>
      <p><b>Army:</b> after ${RANK_ARMY} stealers, join at the <b>Army base</b>. Pick your weapon on the phone (net blaster, laser, grenades or flamethrower) or press Q. The Army base also gives you a tank that shoots shells, to raid stealer bases.</p>
      <p><b>Stealer bases</b> are dirt yards with huts and archer towers. Stealers come out of them and the towers shoot arrows. Break every hut and tower for $300. You can break houses too, but that's a crime if a cop sees it. Broken buildings get rebuilt after a while.</p>
      <p><b>2 to 4 players:</b> if a cop sees one of you do something bad, only that one gets chased (their tag says WANTED). You can punch each other. A cop can bust a wanted player.</p>
      <p><b>Bad guys:</b> when the cops are after you, villagers get scared and run into their houses.</p>
      <p><b>Level up with the cops:</b> every 10 minutes the cops get tougher. If you helped enough since the last time (${HELP_FOR_BOOST} stealers caught, buildings raided or minutes on duty), you get stronger and tougher too.</p>
      <p><b>Cop job:</b> use the Police Station door. Punch stealers for money. Every stealer you take down counts: after ${RANK_LIKED} you get liked (stealers stop stealing from you and go after towns people instead), after ${RANK_SHIRT} you get a t-shirt, glasses and a hat, after ${RANK_SUIT} a cop suit, after ${RANK_ARMY} you can join the army or work in a tank (but stealers get 2x smarter and harder), and after ${RANK_SPY} you are a spy who robs banks (twice the parkour) without the guards noticing.</p>
    </div>`;
  }
}

// ---------- shop / lot ----------
function renderMenu(msg = '') {
  const g = game!;
  const menu = $('menu');
  menu.hidden = !g.menu;
  if (!g.menu) return;
  $('menuMoney').textContent = `You have $${Math.floor(g.money)}`;
  $('menuMsg').textContent = msg;
  $('menuMsg').style.color = msg.startsWith('Bought') ? '#2e7d32' : '#c62828';
  const body = $('menuBody');
  if (g.menu === 'shop') {
    $('menuTitle').textContent = '🛒 Shop';
    body.innerHTML = SHOP_ITEMS.map((it) => {
      const lvl = g.upgrades[it.id] ?? 0;
      const maxed = it.kind === 'upgrade' && lvl >= (it.max ?? 1);
      const owned = (it.kind === 'tool' || it.kind === 'disguise' || it.kind === 'weapon') && g.owned.has(it.id);
      const label = maxed ? 'Maxed' : owned ? 'Owned' : `$${g.priceOf(it.id)}`;
      const extra = it.kind === 'upgrade' ? ` (level ${lvl}/${it.max})` : '';
      return `<div class="row"><div class="name"><b>${it.name}${extra}</b><small>${it.desc}</small></div><button class="pill ${maxed || owned ? 'off' : g.money >= g.priceOf(it.id) ? 'green' : ''}" data-buy="${it.id}">${label}</button></div>`;
    }).join('');
    body.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach((b) =>
      b.addEventListener('click', () => {
        const r = buyItem(b.dataset.buy!);
        if (r !== null) renderMenu(r);
      }),
    );
  } else {
    $('menuTitle').textContent = '🚗 Car lot';
    body.innerHTML = `
      <div class="row"><div class="name"><b>Rent a car</b><small>Yours for ${RENT_SECONDS / 60} minutes.</small></div><button class="pill" data-deal="rent">$${RENT_PRICE}</button></div>
      <div class="row"><div class="name"><b>Buy a sports car</b><small>Super fast. Call it any time from your phone.</small></div><button class="pill ${g.ownsCar ? 'off' : ''}" data-deal="buy">${g.ownsCar ? 'Owned' : `$${BUY_PRICE}`}</button></div>
      <p style="font-size:13px;opacity:.7;margin:10px 4px 0">Or you could just... take one of the cars on the lot. The cops won't like that.</p>`;
    body.querySelectorAll<HTMLButtonElement>('[data-deal]').forEach((b) =>
      b.addEventListener('click', () => {
        if (guest) {
          guest.action('deal', b.dataset.deal!);
          return;
        }
        const r = g.lotDeal(b.dataset.deal as 'rent' | 'buy');
        if (r) renderMenu(r);
        else closeModals();
      }),
    );
  }
}

function copPane(g: Game): string {
  const c = g.cop;
  const mins = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
  let html = `<p style="margin:12px 4px 6px;font-size:13px;opacity:.8"><b>Cop job</b> (Police Station door). ${
    c.everCop ? `Active work: ${mins(c.active)} · ${c.catches} stealers caught.` : 'Punch stealers for money.'
  } Stealers taken down: ${c.busted}.</p>`;
  const rank = (got: boolean, at: number, name: string, desc: string) =>
    `<div class="row"><div class="name"><b>${got ? '✅' : '🔒'} ${name}</b><small>${got ? desc : `After ${at} stealers (${at - c.busted} to go). ${desc}`}</small></div></div>`;
  html += rank(c.liked, RANK_LIKED, 'Liked', "Stealers don't steal from you. They steal from towns people instead, so stop them!");
  html += c.gear
    ? `<div class="row"><div class="name"><b>${c.suit ? 'Cop suit' : 'Cop gear'}</b><small>${c.suit ? 'Shirt, hat, shorts and a badge' : 'T-shirt, navy green glasses and hat (no mask, for now)'}</small></div><button class="pill ${c.wearGear ? 'red' : 'green'}" data-cop="gear">${c.wearGear ? 'Take off' : 'Put on'}</button></div>`
    : rank(false, RANK_SHIRT, 'T-shirt', 'A t-shirt, glasses and a hat (no mask, for now).');
  if (c.gear) html += rank(c.suit, RANK_SUIT, 'Cop suit', 'Shirt, hat, shorts and a badge. Wear it with the button above.');
  html += c.tank
    ? `<div class="row"><div class="name"><b>Work in the ${c.ride === 'tank' ? 'tank' : 'army'}</b><small>${c.ride === 'tank' ? 'Get it at the Police Station. FIRE shoots nets.' : 'Army helmet and your pick of weapon (FIRE). Join at the Army base.'} Catches pay double.</small></div><button class="pill" data-cop="ride">Switch to ${c.ride === 'tank' ? 'army' : 'tank'}</button></div>`
    : rank(false, RANK_ARMY, 'Army or tank', 'Stealers get 2x smarter then.');
  html += rank(c.spy, RANK_SPY, 'Spy', 'Rob banks without the guards noticing. Twice the parkour, and lasers still ring the alarm.');
  if (c.tank)
    html += `<p style="margin:12px 4px 6px;font-size:13px;opacity:.8"><b>Army weapon</b> (FIRE in the army, Q switches)</p>` +
      ARMY_WEAPONS.map(
        (w) =>
          `<div class="row"><div class="name"><b>${w.name}</b><small>${w.desc}</small></div><button class="pill ${g.cur.weapon === w.id ? 'green' : ''}" data-weapon="${w.id}">${g.cur.weapon === w.id ? 'Using' : 'Pick'}</button></div>`,
      ).join('');
  if (g.onDuty)
    html += `<div class="row"><div class="name"><b>Call ${g.inArmy ? 'troops' : 'cops'}</b><small>Or tap S. They raid the stealers. ${g.cur.callCd > 0 ? `Ready in ${Math.ceil(g.cur.callCd)}s.` : `Every ${CALL_COOLDOWN}s.`}</small></div><button class="pill green" id="callBackup">Call</button></div>`;
  html += `<div class="row"><div class="name"><b>Power ${c.boost}</b><small>Help the cops (${c.help}/${HELP_FOR_BOOST} this level) and you level up with them every 10 minutes: more health, harder punches.</small></div></div>`;
  return html;
}

// ---------- HUD ----------
let lastMenu: Game['menu'] = null;
let hudCache = '';
function updateHud(g: Game) {
  const key = [Math.floor(g.money), Math.round(g.player.hp), g.player.maxHp, g.wanted, copLevel(g.time), Math.floor(g.time), g.hint?.text, g.hint?.label, g.owned.has('flamer'), g.banners.map((b) => b.text).join('|'), !!g.overlay, g.cop.onDuty, Math.floor(g.cop.active), g.cop.busted, g.isWorking(), g.vehicle === g.copTank, g.onDuty, g.inArmy, g.cur.weapon, g.cur.bad].join('/');
  if (key === hudCache) return;
  hudCache = key;
  $('money').textContent = `$${Math.floor(g.money).toLocaleString()}`;
  $('hp').style.width = `${Math.max(0, (g.player.hp / g.player.maxHp) * 100)}%`;
  $('stars').innerHTML = Array.from({ length: 5 }, (_, i) => `<span class="${i < g.wanted ? 'on' : ''}">★</span>`).join('');
  $('stars').classList.toggle('flash', g.wanted > 0);
  const c = g.cop;
  const next = g.nextRank();
  $('level').textContent = g.onDuty
    ? `👮 On duty${g.isWorking() ? '' : ' (idle!)'} · ${fmtTime(c.active)} · ${c.catches} caught${next ? ` · ${next.left} to ${next.name}` : ' · spy'}`
    : `Cop level ${copLevel(g.time)} · ${fmtTime(g.time)}`;
  $('banners').innerHTML = g.banners.map((b) => `<div class="banner" style="color:${b.color}">${b.text}</div>`).join('');
  const h = g.hint;
  const keyHint = h?.label ? (isTouch ? '' : ` (E: ${h.label})`) : '';
  $('hint').textContent = h ? `${h.text}${keyHint}` : '';
  const use = $('useBtn');
  use.textContent = h?.label || 'USE';
  use.classList.toggle('dim', !h?.act);
  $('punchBtn').classList.toggle('dim', !!g.vehicle);
  const tank = g.vehicle !== null && g.vehicle === g.copTank;
  const army = !g.vehicle && g.inArmy;
  $('fireBtn').hidden = !g.owned.has('flamer') && !tank && !army;
  $('fireBtn').textContent = tank ? (g.vehicle!.shells ? 'BOOM' : 'NET') : army ? { net: 'NET', laser: 'ZAP', grenade: 'BOOM', flame: 'FIRE' }[g.cur.weapon] : 'FIRE';
  $('callBtn').hidden = !g.onDuty;
  $('swapBtn').hidden = !army;
  const ov = $('overlay');
  ov.hidden = !g.overlay;
  if (g.overlay) {
    $('ovTitle').textContent = g.overlay.title;
    $('ovSub').textContent = g.overlay.sub;
  }
}

// ---------- loop ----------
let last = performance.now();
let saveT = 0;
let phoneT = 0;
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (game) {
    const g = game;
    const inp = readInput();
    const paused = !$('phone').hidden || !$('friend').hidden;
    if (guest) guest.tick(dt, inp);
    else if (host?.friends) {
      // with friends the world keeps going while somebody looks at the phone
      g.update(dt, host.inputs(paused ? { ...inp, mag: 0, punch: false, jump: false, use: false, fire: false } : inp));
      host.afterUpdate(dt);
    } else if (!paused) g.update(dt, inp);
    if (g.menu !== lastMenu) {
      lastMenu = g.menu;
      renderMenu();
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    render(ctx, g, W, H, zoom, now / 1000);
    updateHud(g);
    phoneT += dt;
    if (paused && phoneTab === 'map' && phoneT > 0.1) {
      phoneT = 0;
      drawMinimap($<HTMLCanvasElement>('minimap'), g, mapNear);
    }
    $('phoneClock').textContent = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    saveT += dt;
    if (saveT > 10) {
      saveT = 0;
      writeSave(g);
    }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

document.addEventListener('visibilitychange', () => {
  if (document.hidden && game) writeSave(game);
});

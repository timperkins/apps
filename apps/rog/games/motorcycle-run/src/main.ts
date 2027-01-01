import * as THREE from 'three';
import './style.css';
import { Sfx } from './audio';
import { Bike, BIKES, type BikeDef } from './bike';
import { Fx } from './fx';
import { buildMap, MAPS } from './maps';
import { Pilot } from './pilot';
import { Post } from './post';
import { DT, Ride, type Crash, type Input } from './ride';
import { load, store } from './save';
import { THEMES } from './themes';
import { plain } from './shapes';
import { Things } from './things';
import times from './times.json';
import { World } from './world';

const $ = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!;
const el = { hud: $('#hud'), pad: $('#pad'), panel: $('#panel'), hint: $('#hint'), pop: $('#pop'), wipe: $('#wipe'), clock: $('#clock'), coins: $('#coins b'), num: $('#num'), bar: $('#bar i'), ticks: $('#bar span'), tnt: $<HTMLButtonElement>('#b-tnt') };
const save = load();
const sfx = new Sfx();
const params = new URLSearchParams(location.search);
const STEPPED = import.meta.env.DEV && params.has('step');

const renderer = open3d();
function open3d() {
  try {
    return new THREE.WebGLRenderer({ canvas: $<HTMLCanvasElement>('#view'), antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: STEPPED });
  } catch (e) {
    $('#loading').innerHTML = '<b>This browser can\'t show 3D</b><span>Try Chrome, or turn on "graphics acceleration" in the browser\'s settings and restart it.</span>';
    throw e;
  }
}
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(48, 1, 0.3, 1400);
const sun = new THREE.DirectionalLight('#fff', 3);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.05;
Object.assign(sun.shadow.camera, { left: -30, right: 34, top: 24, bottom: -24, near: 1, far: 120 });
const air = new THREE.HemisphereLight('#fff', '#888', 0.4);
scene.add(sun, sun.target, air);
const fx = new Fx();
scene.add(fx.points);
const post = new Post(renderer);
const pmrem = new THREE.PMREMGenerator(renderer);

type Mode = 'title' | 'play' | 'pause' | 'done' | 'garage' | 'maps';
let mode: Mode = 'title';
let map = 0;
let world: World;
let things: Things;
let ride: Ride;
let bike: Bike;
let pilot: Pilot | null = null;
let env: THREE.WebGLRenderTarget | null = null;

// one ride
let clock = 0;
/** seconds won back with stunts, and the stunts done one after another */
let bonus = 0;
let tricks = 0;
let combo = 0;
let comboLeft = 0;
/** real seconds of slow motion left */
let slowmo = 0;
let rings = 0;
let coins = 0;
let falls = 0;
let streak = 0;
let started = false;
let deadFor = -1;
let gulped = false;
let squat = 0;
let shake = 0;
let flash = 0;
let doneFor = 0;
let show = 0;
const look = new THREE.Vector3();
const eye = new THREE.Vector3();
let cut = true;
/** the camera is under water */
let wet = false;
const wreck = { bike: new THREE.Vector4(), man: new THREE.Vector4(), bikeV: new THREE.Vector4(), manV: new THREE.Vector4() };

const def = () => BIKES.find((b) => b.id === save.bike) ?? BIKES[0];
function putBike(d: BikeDef) {
  if (bike) scene.remove(bike.group);
  bike = new Bike(d);
  scene.add(bike.group);
  if (LEVELS[level].plain) plain(bike.group);
}

function loadMap(i: number) {
  map = i;
  if (world) { world.free(); scene.remove(things.group); }
  const theme = THEMES[MAPS[i].world];
  const track = buildMap(i);
  ride = new Ride(track, def());
  world = new World(track, theme, i + 1);
  things = new Things(world, ride, fx);
  things.slam = (far) => { if (mode !== 'play' || far > 40) return; sfx.slam(1 - far / 45); shake = Math.max(shake, 0.6 * (1 - far / 40)); };
  wet = false;
  scene.background = null;
  sfx.under(false);
  scene.add(world.group, things.group);
  if (LEVELS[level].plain) { plain(world.group); plain(things.group); }
  fx.clear();
  // the sky also lights things and shows up in shiny paint
  const s = new THREE.Scene();
  s.add(world.sky.dome);
  world.sky.dome.position.set(0, 0, 0);
  env?.dispose();
  env = pmrem.fromScene(s, 0, 1, 1200);
  world.group.add(world.sky.dome);
  scene.environment = env.texture;
  scene.environmentIntensity = theme.fill;
  scene.fog = new THREE.Fog(theme.fog, 60, theme.far * 1.35);
  sun.color.set(theme.light);
  air.color.set(theme.sky[1]).lerp(new THREE.Color('#ffffff'), 0.5);
  air.groundColor.set(theme.land2);
  sun.intensity = theme.power;
  // a moonlit rider should still be easy to see
  air.intensity = theme.stars || theme.liquid === 'lava' ? 1 : 0.4;
  el.ticks.innerHTML = track.checks.slice(1).map((c) => `<em style="left:${(c.x / track.length) * 100}%"></em>`).join('');
  el.num.textContent = String(i + 1);
  clock = coins = falls = streak = doneFor = shake = bonus = tricks = combo = comboLeft = slowmo = rings = 0;
  started = false;
  deadFor = -1;
  cut = true;
  bike.machine.visible = bike.rider.visible = true;
  pilot = null;
}

// ---------- input
const keys = new Set<string>();
const held = { go: false, brake: false, jump: false, back: false, front: false, tnt: false };
/** A quick tap can begin and end between two pictures on a slow computer. It still counts. */
const tapped = { jump: false, tnt: false };
function input(): Input {
  const i = read();
  tapped.jump = tapped.tnt = false;
  return i;
}
function read(): Input {
  if (pilot) return pilot.next();
  const k = (...c: string[]) => c.some((x) => keys.has(x));
  const air = ride.st.mode === 'air';
  const back = k('ArrowLeft', 'KeyA');
  const down = k('ArrowDown', 'KeyS');
  // like the classic stunt games: up is gas, and then left and right lean
  const over = k('ArrowUp', 'KeyW') && k('ArrowRight', 'KeyD');
  return {
    go: held.go || k('ArrowRight', 'KeyD', 'ArrowUp', 'KeyW'),
    brake: held.brake || (!air && (back || down)),
    jump: held.jump || tapped.jump || k('Space'),
    tnt: held.tnt || tapped.tnt || k('KeyT', 'KeyB', 'Enter'),
    flip: held.back || k('KeyQ') || (air && back) ? 1 : held.front || k('KeyE') || (air && (down || over)) ? -1 : 0,
  };
}
addEventListener('keydown', (e) => {
  sfx.unlock();
  if (e.key === 'Shift' && !e.repeat) gift();
  if (e.code === 'Escape' || e.code === 'KeyP') { if (mode === 'play') pause(); else if (mode === 'pause') resume(); return; }
  if (mode === 'play') { if (/^(Arrow|Space|Enter)/.test(e.code)) e.preventDefault(); if (!e.repeat) { keys.add(e.code); if (e.code === 'Space') tapped.jump = true; if (/^(KeyT|KeyB|Enter)$/.test(e.code)) tapped.tnt = true; again(); } }
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); if (mode === 'play') pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'play') pause(); });
addEventListener('contextmenu', (e) => e.preventDefault());
for (const [id, k] of [['go', 'go'], ['brake', 'brake'], ['jump', 'jump'], ['back', 'back'], ['front', 'front'], ['tnt', 'tnt']] as const) {
  const b = $(`#b-${id}`);
  const set = (on: boolean) => { held[k] = on; b.classList.toggle('on', on); };
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); sfx.unlock(); try { b.setPointerCapture(e.pointerId); } catch { /* the finger is already gone */ } set(true); if (k === 'jump' || k === 'tnt') tapped[k] = true; again(); });
  for (const x of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(x, () => set(false));
}
const touch = matchMedia('(pointer: coarse)').matches;

// ---------- messages
function pop(text: string, small = '', bad = false) {
  const d = document.createElement('div');
  d.textContent = text;
  if (bad) d.className = 'bad';
  if (small) { const s = document.createElement('small'); s.textContent = small; d.append(s); }
  el.pop.replaceChildren(d);
}
/** The Shift key is a cheat: 100 coins, on any screen. */
function gift() {
  save.coins += 100;
  store(save);
  sfx.coin(12);
  if (mode === 'garage') garage();
  else for (const b of el.panel.querySelectorAll('.purse b')) b.textContent = String(save.coins);
  pop('+100 coins!', `You have ${save.coins}`);
}
/** After a crash, any button gets you back on the bike right away. */
function again() { if (mode === 'play' && deadFor > 0.35 && deadFor < WRECK) deadFor = WRECK; }
const WRECK = 1.15;
const STUNT = { flip: 0.5, close: 0.3, ring: 0.2 };
/** A stunt takes time off the clock. Several in a row make a combo, which pays coins. */
function stunt(text: string, secs: number) {
  tricks++;
  bonus += secs;
  combo = comboLeft > 0 ? combo + 1 : 1;
  comboLeft = 3.5;
  let small = `-${secs.toFixed(1)} seconds`;
  if (combo > 1) { coins += combo; small += `, combo x${combo}: +${combo} coins`; }
  pop(text, small);
}
let hintLeft = 0;
let hintNow = '';
function hint(text: string, secs = 3.4, hot = false, say = true) {
  if (text === hintNow && hintLeft > 0) { hintLeft = secs; return; }
  el.hint.textContent = hintNow = text;
  el.hint.hidden = false;
  el.hint.classList.toggle('hot', hot);
  hintLeft = secs;
  if (say) sfx.speak(text);
}
const HINTS: Record<string, string> = {
  go: touch ? 'Hold GO to ride!' : 'Hold the right arrow to ride!',
  jump: touch ? 'Tap JUMP before the water!' : 'Press space to jump over the water!',
  flip: touch ? 'In the air, hold a round arrow to flip!' : 'In the air, hold the left arrow to do a backflip!',
  loop: 'Loop-de-loop! Keep holding go!',
  blast: 'Ride right into the barrels!',
};
let hinted = new Set<string>();
const OUCH: Record<Crash, string[]> = {
  water: ['SPLASH!', 'Go faster, then jump at the edge'], blade: ['OUCH!', 'Jump over the blades'], fire: ['TOASTED!', 'Wait until the fire stops'],
  wall: ['BONK!', 'Jump a little sooner'], tube: ['MISSED!', 'You have to go in the tube'], landing: ['CRASH!', 'Land on your wheels'],
  eaten: ['CHOMP!', 'Something was hungry'], boulder: ['SQUASHED!', 'Throw TNT at the boulder'], gate: ['BONK!', 'Blow up the boulder to open the gate'],
  crush: ['SQUASHED!', 'Wait until it goes up, then go'], mine: ['BOOM!', 'Hold go to rise, let go to sink'], fall: ['WHOOOOPS!', 'Bounce from cloud to cloud'],
};

// ---------- a frame
function step(dt: number) {
  const s = ride.st;
  const was = s.mode;
  if (deadFor >= 0) {
    deadFor += dt;
    tumble(dt);
    if (deadFor > WRECK) {
      if (deadFor < 9) { deadFor = 10; el.wipe.className = 'in'; }
      else if (deadFor > 10.2) {
        ride.respawn();
        deadFor = -1;
        bike.machine.visible = bike.rider.visible = true;
        cut = true;
        streak = 0;
        el.wipe.className = 'out';
        setTimeout(() => (el.wipe.className = ''), 320);
      }
    }
    ride.st.t += dt;
  } else {
    acc += dt;
    while (acc >= DT) {
      acc -= DT;
      const inp = input();
      gas = inp.go;
      lean = inp.flip;
      if (inp.go || inp.jump) started = true;
      ride.step(inp);
      if (ride.st.mode === 'crash') break;
    }
  }
  if (started && was !== 'done' && mode === 'play') clock += dt;
  for (const e of ride.events.splice(0)) happen(e);
}
let acc = 0;
let gas = false;
let lean = 0;

function happen(e: (typeof ride.events)[number]) {
  const s = ride.st;
  const quiet = mode !== 'play' && mode !== 'done';
  const road = new THREE.Color(world.theme.road);
  switch (e.type) {
    case 'jump': if (!quiet) sfx.jump(); fx.burst(8, s.x - 0.8, s.y + 0.1, s.z, 2, { life: 0.6, size: 0.4, grow: 1, color: road, alpha: 0.5 }, 1); break;
    case 'boost': if (!quiet) sfx.boost(); break;
    case 'spring': if (!quiet) sfx.spring(); break;
    case 'tube': if (!quiet && e.on) sfx.tube(); break;
    case 'land':
      squat = Math.min(1, e.hard / 14);
      if (!quiet) sfx.land(e.hard);
      if (e.hard > 3) fx.burst(Math.min(26, 6 + e.hard), s.x, s.y + 0.1, s.z, 2 + e.hard * 0.2, { life: 0.8, size: 0.45, grow: 1.5, color: road, alpha: 0.5, drag: 1.5 }, 1.5);
      if (e.flips && !quiet) {
        sfx.flip(e.flips);
        const many = ['', '', 'DOUBLE ', 'TRIPLE ', 'QUADRUPLE '][e.flips] ?? 'MEGA ';
        stunt(`${e.clean ? 'PERFECT ' : ''}${many}${e.front ? 'FRONT FLIP' : 'BACKFLIP'}!`, e.flips * STUNT.flip);
        fx.burst(30, s.x, s.y + 0.3, s.z, 6, { life: 0.6, size: 0.16, color: new THREE.Color(5, 3, 0.4), glow: true, fall: 10 }, 4);
      } else if (e.air > 1.9 && !quiet) pop('BIG AIR!');
      break;
    case 'coin': coins++; streak++; if (!quiet) sfx.coin(streak % 13); { const c = world.track.coins[e.i]; fx.burst(7, c.x, c.y, c.z, 3, { life: 0.4, size: 0.16, color: new THREE.Color(4, 2.6, 0.5), glow: true }); } break;
    case 'blast':
      fx.boom(e.x + 0.5, s.y + 0.4, s.z);
      shake = 1;
      flash = 0.6;
      if (!quiet) { sfx.boom(); slowmo = 0.3; hint(touch ? 'Hold a round arrow to flip!' : 'Hold left to flip!', 1.6, false, false); }
      break;
    case 'load': if (!quiet) sfx.load(); break;
    case 'cannon':
      for (let i = 0; i < 3; i++) fx.burst(26, s.x + 2 + i * 0.5, s.y + 1.6 + i * 0.4, s.z, 5 + i * 3, { life: 1.1, size: 1.1, grow: 3, color: i ? new THREE.Color('#b9b4ac') : new THREE.Color(5, 2, 0.4), alpha: 0.6, glow: !i, drag: 2 }, 2);
      shake = 1;
      if (!quiet) { sfx.boom(); slowmo = 0.3; }
      break;
    case 'crates':
      shake = Math.max(shake, 0.4);
      fx.burst(26, s.x + 0.8, s.y + 0.8, s.z, 8, { life: 0.9, size: 0.16, color: new THREE.Color('#c79a5b'), fall: 14 }, 5);
      fx.burst(8, s.x + 0.8, s.y + 0.6, s.z, 3, { life: 0.8, size: 0.9, grow: 1.5, color: road, alpha: 0.4 }, 1);
      coins += 2;
      if (!quiet) sfx.smash();
      break;
    case 'crumble': if (!quiet) { sfx.crumble(); hint('The bridge is falling! Go, go, go!', 1.8, true); } break;
    case 'ring':
      rings++;
      if (!quiet) { sfx.ring(rings % 3 || 3); stunt('RING!', STUNT.ring); }
      break;
    case 'close': if (!quiet) { sfx.close(); stunt('CLOSE CALL!', STUNT.close); } break;
    case 'bounce':
      if (!quiet) sfx.bounce();
      fx.burst(16, s.x, s.y + 0.2, s.z, 4, { life: 0.7, size: 0.7, grow: 1, color: new THREE.Color('#ffffff'), alpha: 0.6, drag: 2 }, 1.5);
      break;
    case 'lift': if (!quiet) sfx.motor2(); break;
    case 'zip': if (!quiet) { sfx.zip(); hint(touch ? 'Hold a round arrow to spin!' : 'Hold left to spin!', 2, false, false); } break;
    case 'jet':
      if (quiet) break;
      if (e.on) { sfx.boost(); hint(touch ? 'Hold GO to fly up. Let go to sink!' : 'Hold the right arrow to fly up. Let go to sink!', 5, true); } else sfx.spring();
      break;
    case 'check': things.check(e.i); if (!quiet) { sfx.check(); pop('CHECKPOINT!'); } break;
    case 'chase': if (!quiet) { hint('Boulder! Grab the TNT!', 5, true); } shake = 0.5; break;
    case 'tnt': if (!quiet) { sfx.check(); hint(touch ? 'Press the TNT button!' : 'Press T to throw the TNT!', 4, true); } break;
    case 'drop': if (!quiet) sfx.tick(); hintLeft = 0; break;
    case 'boom':
      fx.boom(e.x, e.y + 1.5, s.z);
      if (e.left <= 0) fx.burst(46, e.x, e.y + 2, s.z, 13, { life: 1.6, size: 0.7, color: new THREE.Color(world.theme.wall2), fall: 16 }, 9);
      shake = 1;
      flash = 0.5;
      if (!quiet) { sfx.boom(); if (!e.left) slowmo = 0.5; pop(e.left > 0 ? 'KABOOM!' : 'BOULDER BLOWN UP!', e.left > 0 ? `${e.left} more to go` : ''); }
      break;
    case 'crash': crash(e.why, quiet); break;
    case 'finish':
      if (quiet) break;
      sfx.win();
      doneFor = 0.001;
      for (let i = 0; i < 130; i++) fx.add({ x: s.x + 4 + Math.random() * 12, y: s.y + 6 + Math.random() * 3, z: s.z + (Math.random() - 0.5) * 8, vx: 5 * Math.random(), vy: Math.random() * 3, vz: 0, life: 3, size: 0.24, color: new THREE.Color().setHSL(Math.random(), 0.95, 0.55), fall: 4, drag: 1 });
  }
}

function crash(why: Crash, quiet: boolean) {
  const s = ride.st;
  falls++;
  combo = comboLeft = 0;
  if (!quiet) slowmo = 0.22;
  deadFor = 0;
  gulped = why === 'eaten' || why === 'water';
  shake = 0.7;
  wreck.bike.set(s.x, s.y, s.z, s.ang);
  wreck.man.copy(wreck.bike);
  const back = why === 'wall' || why === 'gate' || why === 'blade' ? -0.25 : 0.55;
  wreck.bikeV.set(s.vx * back, Math.max(3, s.vy * 0.3 + 4), 0.6, -4);
  wreck.manV.set(s.vx * (back + 0.2), Math.max(5, s.vy * 0.4 + 6.5), 1.6, -6.5);
  if (why === 'water') {
    if (world.theme.liquid === 'lava') { fx.burst(50, s.x, 0.4, s.z, 5, { life: 1, size: 0.5, color: new THREE.Color(world.theme.water).multiplyScalar(4), glow: true, fall: 13 }, 9); fx.burst(20, s.x, 0.6, s.z, 2, { life: 1.6, size: 1.2, grow: 2, color: new THREE.Color('#2a2422'), alpha: 0.6 }, 3); }
    else fx.splash(s.x, s.z, new THREE.Color(world.theme.foam), 1.3);
  } else fx.burst(24, s.x, s.y + 0.8, s.z, 7, { life: 0.5, size: 0.13, color: new THREE.Color(5, 3, 1), glow: true, fall: 12 }, 3);
  if (why === 'mine') fx.boom(s.x + 0.8, s.y + 0.8, s.z);
  if (why === 'fire') fx.burst(20, s.x, s.y + 1, s.z, 2, { life: 1.4, size: 0.9, grow: 1.6, color: new THREE.Color('#26211e'), alpha: 0.7 }, 3);
  if (quiet) return;
  if (why === 'water') sfx.splash(); else if (why === 'eaten') sfx.chomp(); else if (why === 'mine') sfx.boom(); else if (why === 'crush') sfx.slam(1); else if (why === 'fall') sfx.close(); else sfx.crash();
  pop(OUCH[why][0], OUCH[why][1], true);
}
/** Bike and rider fly apart and bounce. */
function tumble(dt: number) {
  bike.group.position.set(0, 0, 0);
  bike.group.rotation.set(0, 0, 0);
  bike.flail(deadFor);
  if (gulped) { bike.machine.visible = bike.rider.visible = false; return; }
  for (const [p, v, o, cx, cy, r] of [[wreck.bike, wreck.bikeV, bike.machine, 0, 0.7, 0.6], [wreck.man, wreck.manV, bike.rider, -0.2, 1.3, 0.35]] as const) {
    v.y -= 22 * dt;
    p.x += v.x * dt; p.y += v.y * dt; p.z += v.z * dt; p.w += v.w * dt;
    const road = ride.below(p.x, p.y + 2);
    const low = (road ? road.y : ride.inSea(p.x) ? -19 : -4) + r - cy;
    if (p.y < low) { p.y = low; if (v.y < -4) fx.burst(6, p.x, low + 0.1, p.z, 2, { life: 0.6, size: 0.5, grow: 1.2, color: new THREE.Color(world.theme.road), alpha: 0.45 }, 1); v.y = Math.abs(v.y) * 0.45; v.x *= 0.7; v.z *= 0.6; v.w *= 0.55; }
    o.rotation.set(0, 0, p.w);
    o.position.set(p.x - Math.cos(p.w) * cx + Math.sin(p.w) * cy, p.y + cy - Math.sin(p.w) * cx - Math.cos(p.w) * cy, p.z);
  }
}

function pose(dt: number) {
  const s = ride.st;
  if (deadFor >= 0) return;
  // inside a cannon
  if (mode !== 'garage') bike.machine.visible = bike.rider.visible = s.fuse <= 0;
  bike.machine.position.set(0, 0, 0);
  bike.rider.position.set(0, 0, 0);
  bike.machine.rotation.set(0, 0, 0);
  bike.rider.rotation.set(0, 0, 0);
  bike.group.position.set(s.x - Math.sin(s.ang) * s.lift, s.y + Math.cos(s.ang) * s.lift, s.z);
  let yaw = 0;
  let wheelie = 0;
  if (s.mode !== 'air') {
    const a = ride.pt(s.strip, s.s - 0.8);
    const b = ride.pt(s.strip, s.s + 0.8);
    yaw = -Math.atan2(b.z - a.z, 1.6);
    if (gas && s.v < 11 && s.v > 0.5 && !b.loop) wheelie = 0.2 * (1 - s.v / 11);
  }
  smooth.yaw += (yaw - smooth.yaw) * Math.min(1, dt * 10);
  smooth.wheelie += (wheelie - smooth.wheelie) * Math.min(1, dt * 7);
  bike.group.rotation.set(0, smooth.yaw, s.ang + smooth.wheelie, 'YXZ');
  if (smooth.wheelie > 0.005) bike.group.position.y += Math.sin(smooth.wheelie) * 0.85;
  const v = s.mode === 'air' ? s.vx : s.v;
  bike.roll(v * dt, s.mode === 'air' && gas ? 26 * dt : (v + (gas && v < 9 ? 7 : 0)) * dt);
  squat = Math.max(0, squat - dt * 3);
  bike.pose(s.mode === 'air' ? (lean ? -lean : 0.15) : gas ? 0.25 : -0.2, squat, dt, s.mode === 'air' && (s.big || (s.jet >= 0 && !gas)) && !lean && Math.abs(s.spin) < 3 && s.air > 0.25 && s.vy > -12);
  if (s.mode !== 'air' && gas && s.v > 2 && s.v < 40 && !s.tube && !ride.pt(s.strip, s.s).loop && Math.random() < dt * (s.v < 12 ? 60 : 26)) {
    fx.add({ x: s.x - 0.9, y: s.y + 0.1, z: s.z + (Math.random() - 0.5) * 0.3, vx: -1 - Math.random() * 3, vy: 1 + Math.random() * 2.4, vz: (Math.random() - 0.5) * 2, life: 0.8, size: 0.3, grow: 1.6, color: new THREE.Color(world.theme.road), alpha: 0.42, drag: 1.2 });
  }
  if (s.big && s.mode === 'air') fx.add({ x: s.x - 0.8, y: s.y + 0.7, z: s.z + (Math.random() - 0.5) * 0.4, vx: s.vx * 0.2, vy: s.vy * 0.2, life: 1, size: 0.5, grow: 1.6, color: new THREE.Color('#cfc8bd'), alpha: 0.4 });
  if (s.boost > 0) for (let i = 0; i < 2; i++) fx.add({ x: s.x - Math.cos(s.ang) * 1.1 - Math.sin(s.ang) * 0.95, y: s.y - Math.sin(s.ang) * 1.1 + Math.cos(s.ang) * 0.95, z: s.z + 0.19, vx: s.vx * 0.5 - 5, vy: s.vy * 0.5 + Math.random(), vz: (Math.random() - 0.5), life: 0.25, size: 0.32, grow: 0.9, color: i ? new THREE.Color(1, 2, 6) : new THREE.Color(5, 2, 0.4), alpha: 0.8, glow: true });
}
const smooth = { yaw: 0, wheelie: 0, far: 1, side: 0, chase: 0, loop: 0, sky: 0 };

function shoot(dt: number, real: number) {
  const s = ride.st;
  const tall = camera.aspect < 1;
  if (mode === 'garage') {
    show += dt * 0.5;
    const p = bike.group.position;
    const d = tall ? 6.4 : 4.6;
    eye.set(p.x + Math.sin(show) * d, p.y + 1.7, p.z + Math.cos(show) * d);
    look.set(p.x, p.y + (tall ? 0.7 : 0.62), p.z);
  } else {
    const p = s.mode === 'ground' || s.mode === 'done' ? ride.pt(s.strip, s.s) : null;
    const loop = p?.loop ?? 0;
    const v = Math.max(0, s.mode === 'air' ? s.vx : loop ? 18 : s.v);
    const road = ride.below(s.x + 2, s.y + 1);
    const high = s.mode === 'air' ? Math.max(0, s.y - (road ? road.y : 5)) : 0;
    const far = 1 + Math.min(0.35, v * 0.008) + Math.min(s.big ? 0.5 : 0.35, high * 0.035);
    smooth.far += (far - smooth.far) * Math.min(1, dt * 2.2);
    // in a tube the camera swings around behind the bike
    smooth.side += ((s.tube && !loop ? 1 : 0) - smooth.side) * Math.min(1, dt * 1.8);
    let tx = s.x;
    let ty = s.y;
    let tz = s.z;
    if (deadFor >= 0) { tx = wreck.bike.x; ty = Math.max(1, wreck.bike.y); }
    if (loop) {
      const l = loopCenter(loop);
      tx = l.x + (s.x - l.x) * 0.25; ty = l.y + (s.y - l.y) * 0.25 - 2; tz = l.z;
    }
    const q = smooth.side;
    const lead = (tall ? 4.4 : 5.4) * (1 - q * 0.3);
    const to = new THREE.Vector3(tx + lead, ty + 1.75, tz);
    const k = smooth.far;
    const from = tall
      ? new THREE.Vector3(tx - (8.6 + q) * k, ty + 4.1 * k, tz + (8.4 - q * 3.6) * k)
      : new THREE.Vector3(tx - (4 + q * 4) * k, ty + (3.1 - q * 0.2) * k, tz + (11.2 - q * 3.4) * k);
    // step back far enough to see the whole loop
    smooth.loop += ((loop ? 1 : 0) - smooth.loop) * Math.min(1, dt * 3);
    if (smooth.loop > 0.01) from.lerp(tall ? new THREE.Vector3(tx - 11, ty + 4, tz + 27) : new THREE.Vector3(tx - 7, ty + 3.5, tz + 19), smooth.loop);
    // while the boulder is after you, look from behind it, so you see how close it is and what's ahead
    smooth.chase += ((s.chase >= 0 ? 1 : 0) - smooth.chase) * Math.min(1, dt * 2.5);
    if (cut) smooth.chase = s.chase >= 0 ? 1 : 0;
    if (smooth.chase > 0.01) {
      from.lerp(tall ? new THREE.Vector3(tx - 21, ty + 10, tz + 10) : new THREE.Vector3(tx - 15, ty + 6, tz + 12.5), smooth.chase);
      to.lerp(tall ? new THREE.Vector3(tx - 1.5, ty + 0.4, tz) : new THREE.Vector3(tx - 0.5, ty + 1.4, tz), smooth.chase);
    }
    // up in the sky, look from lower down, so you see more of it
    const up = ride.track.skies.some((z) => s.x > z.x0 - 5 && s.x < z.x1 + 12) ? 1 : 0;
    smooth.sky += (up - smooth.sky) * Math.min(1, dt * 1.5);
    if (cut) smooth.sky = up;
    from.y -= smooth.sky * 2.4;
    to.y += smooth.sky * 0.9;
    if (cut) { look.copy(to); eye.copy(from); cut = false; }
    look.x += (to.x - look.x) * Math.min(1, dt * 9);
    look.y += (to.y - look.y) * Math.min(1, dt * 5.5);
    look.z += (to.z - look.z) * Math.min(1, dt * 4);
    eye.x += (from.x - eye.x) * Math.min(1, dt * 9);
    eye.y += (from.y - eye.y) * Math.min(1, dt * 5);
    eye.z += (from.z - eye.z) * Math.min(1, dt * 4);
  }
  shake = Math.max(0, shake - real * 1.6);
  const chase = s.chase >= 0 ? Math.max(0, 1 - (s.x - s.bx) / 22) * 0.12 : 0;
  const j = shake * shake * 0.45 + chase;
  camera.position.set(eye.x + (Math.random() - 0.5) * j, eye.y + (Math.random() - 0.5) * j, eye.z + (Math.random() - 0.5) * j);
  camera.lookAt(look);
}
const centers = new WeakMap<object, Map<number, THREE.Vector3>>();
function loopCenter(id: number) {
  let m = centers.get(ride.track);
  if (!m) centers.set(ride.track, (m = new Map()));
  let c = m.get(id);
  if (!c) {
    const pts = ride.track.strips.flatMap((s) => s.pts.filter((p) => p.loop === id));
    c = pts.reduce((a, p) => a.add(new THREE.Vector3(p.x, p.y, p.z)), new THREE.Vector3()).divideScalar(pts.length);
    m.set(id, c);
  }
  return c;
}

function weather(dt: number) {
  const a = world.theme.air;
  if (dt > 0 && wet) {
    // bubbles instead of weather
    for (let i = 0; i < 2; i++) if (Math.random() < dt * 22) fx.add({ x: look.x + (Math.random() - 0.3) * 30, y: look.y - 5 + Math.random() * 8, z: look.z + 4 - Math.random() * 14, vx: Math.random() - 0.5, vy: 2 + Math.random() * 1.5, life: 3, size: 0.1 + Math.random() * 0.14, color: new THREE.Color('#e6fbff'), alpha: 0.7 });
    if (Math.random() < dt * 26 && deadFor < 0) fx.add({ x: ride.st.x - 0.9, y: ride.st.y + 0.8, z: ride.st.z + 0.2, vx: 1, vy: 2.5, vz: Math.random() - 0.5, life: 1.6, size: 0.17 + Math.random() * 0.12, color: new THREE.Color('#e6fbff'), alpha: 0.8 });
    return;
  }
  if (!a || dt <= 0) return;
  const per = { snow: 90, rain: 170, ember: 34, dust: 12, leaf: 9 }[a];
  let n = per * dt;
  if (Math.random() < n % 1) n++;
  for (let i = 0; i < Math.floor(n); i++) {
    const x = look.x + (Math.random() - 0.35) * 46;
    const z = look.z + 8 - Math.random() * 30;
    const y = look.y + Math.random() * 16 - 3;
    if (a === 'snow') fx.add({ x, y: y + 4, z, vx: -3, vy: -2.6, vz: Math.random() - 0.5, life: 3.4, size: 0.09 + Math.random() * 0.09, color: new THREE.Color('#fff'), alpha: 1 });
    else if (a === 'rain') fx.add({ x, y: y + 8, z, vx: -5, vy: -30, life: 0.55, size: 0.07, color: new THREE.Color('#b9cfe6'), alpha: 0.7 });
    else if (a === 'ember') fx.add({ x, y: y - 5, z, vx: Math.random() - 0.5, vy: 1.5 + Math.random() * 2, vz: 0, life: 3, size: 0.09, color: new THREE.Color(5, 1.4, 0.2), glow: true });
    else if (a === 'dust') fx.add({ x, y: y - 3, z, vx: -2.5, vy: 0.2, life: 4, size: 2.4, grow: 0.5, color: new THREE.Color(world.theme.fog), alpha: 0.1 });
    else fx.add({ x, y: y + 4, z, vx: -1.5, vy: -1.4, vz: Math.sin(x), life: 4, size: 0.16, color: new THREE.Color(world.theme.grass ?? '#7a8a3a').multiplyScalar(1.3), alpha: 1 });
  }
  if (MAPS[map].world === 'storm' && Math.random() < dt * 0.14) { flash = 1; if (mode === 'play') sfx.thunder(); }
}

/** Under water everything turns blue and misty, and the sky is gone. */
function sea() {
  const now = camera.position.y < -0.2;
  if (now === wet) return;
  wet = now;
  const t = world.theme;
  const c = new THREE.Color(t.water).lerp(new THREE.Color('#1a86a8'), 0.55);
  scene.fog = wet ? new THREE.Fog(c, 4, 62) : new THREE.Fog(t.fog, 60, t.far * 1.35);
  scene.background = wet ? c : null;
  world.sky.dome.visible = world.hills.visible = !wet;
  air.intensity = wet ? 1.6 : t.stars || t.liquid === 'lava' ? 1 : 0.4;
  sfx.under(wet && mode === 'play');
  if (mode === 'play') sfx.splash();
  const s = ride.st;
  fx.splash(s.x + 2, s.z + 3, new THREE.Color(t.foam), 1);
}

function frame(real: number) {
  slowmo = Math.max(0, slowmo - real);
  const dt = mode === 'play' && slowmo > 0 ? real * 0.3 : real;
  comboLeft -= dt;
  const run = mode !== 'pause' && mode !== 'maps';
  if (run && mode !== 'garage') step(dt);
  const moving = run ? dt : 0;
  const s = ride.st;
  if (mode === 'title' && (s.mode === 'done' || falls > 6)) { loadMap((map + 1) % MAPS.length); pilot = new Pilot(ride, 1.8, 0.14); }
  if (mode === 'garage') { bike.pose(0, 0, dt); }
  else if (run) pose(dt);
  things.update(s.t, moving);
  weather(moving);
  fx.update(moving);
  flash = Math.max(0, flash - dt * 2.4);
  shoot(Math.max(dt, 0.0001), dt);
  sea();
  sun.position.set(look.x + world.theme.sun[0] * 60, look.y + world.theme.sun[1] * 60, look.z + world.theme.sun[2] * 60);
  sun.target.position.copy(look);
  sun.intensity = world.theme.power * (1 + flash * 1.5);
  world.liquid.update(s.t, look.x);
  world.sky.update(s.t, flash * 0.6, camera.position);
  hud(real);
  sfx.music(mode === 'play' || mode === 'done' ? (s.chase >= 0 ? 0.42 : 0.3) : mode === 'title' || mode === 'garage' || mode === 'maps' ? 0.16 : 0);
  sfx.engine(Math.min(1, Math.abs(s.mode === 'air' ? s.vx + (gas ? 5 : 0) : s.v) / 32), gas, mode === 'play' && deadFor < 0 ? 1 : 0);
  sfx.roll(mode === 'play' && s.chase >= 0 && deadFor < 0 ? Math.max(0.15, 1 - (s.x - s.bx) / 26) : 0);
  if (doneFor > 0 && mode === 'play') { doneFor += dt; if (doneFor > 1.5) results(); }
}

let shown = '';
function hud(dt: number) {
  if (mode !== 'play') return;
  const s = ride.st;
  const now = Math.max(0, clock - bonus).toFixed(1);
  const t = `${now}|${coins}`;
  if (t !== shown) { shown = t; el.clock.textContent = now; el.coins.textContent = String(coins); }
  el.bar.style.transform = `scaleX(${Math.max(0, Math.min(1, s.x / ride.track.length))})`;
  const can = s.tnt > 0 && deadFor < 0;
  if (el.tnt.hidden === can) { el.tnt.hidden = !can; if (!can) held.tnt = false; }
  for (const h of ride.track.hints) if (!hinted.has(h.text) && s.x >= h.x - 1 && s.x < h.x + 30) { hinted.add(h.text); hint(HINTS[h.text], h.text === 'go' ? 6 : 4); }
  if (s.chase >= 0 && s.tnt > 0 && deadFor < 0) hint(touch ? 'Press the TNT button!' : 'Press T to throw the TNT!', 0.4, true, false);
  hintLeft -= dt;
  if (hintLeft <= 0 && !el.hint.hidden) { el.hint.hidden = true; hintNow = ''; }
}

// ---------- screens
const ICON = {
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>', next: '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
  loud: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9zM16.5 8.5a5 5 0 0 1 0 7M19 6a9 9 0 0 1 0 12"/></svg>', mute: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9zM17 9l5 6M22 9l-5 6"/></svg>',
};
const star = (on: boolean, i = 0) => `<svg class="star${on ? ' on' : ''}" style="animation-delay:${0.25 + i * 0.3}s" viewBox="0 0 24 24"><path d="M12 2.2l3 6.4 7 .9-5.1 4.8 1.3 6.9L12 17.8l-6.2 3.4 1.3-6.9L2 9.5l7-.9z"/></svg>`;
const stars = (n: number) => `<span class="stars">${[0, 1, 2].map((i) => star(i < n, i)).join('')}</span>`;
const total = () => save.stars.reduce((a, b) => a + (b ?? 0), 0);
const purse = () => `<div class="purse"><span>${star(true).replace('animation-delay', '--d')}${total()}</span><span><i class="coin"></i><b>${save.coins}</b></span></div>`;
function screen(cls: string, html: string, on: Record<string, (b: HTMLElement) => void>) {
  el.panel.className = cls;
  el.panel.innerHTML = html;
  el.panel.hidden = false;
  el.panel.scrollTop = 0;
  for (const b of el.panel.querySelectorAll<HTMLElement>('[data-do]')) b.onclick = () => { sfx.unlock(); sfx.click(); on[b.dataset.do!]?.(b); };
}
function setMode(m: Mode) {
  mode = m;
  const play = m === 'play';
  tapped.jump = tapped.tnt = false;
  el.hud.hidden = el.pad.hidden = !play;
  if (play) el.panel.hidden = true;
  else { el.hint.hidden = true; hintLeft = 0; keys.clear(); el.pop.replaceChildren(); }
}

function title() {
  setMode('title');
  if (!pilot) { loadMap(save.open); pilot = new Pilot(ride, 1.8, 0.14); }
  screen('title', `
    <div class="bar"><h1>Motorcycle<span>Run!</span></h1></div>
    <div class="buttons">
      <button class="big" data-do="play">${save.open ? `Ride map ${save.open + 1}` : 'Ride!'}</button>
      <button class="small" data-do="maps">Maps</button>
      <button class="small" data-do="garage">Garage</button>
      ${purse()}
      <button class="round" data-do="mute" aria-label="Sound">${sfx.muted ? ICON.mute : ICON.loud}</button>
    </div>`, {
    play: () => start(save.open), maps, garage,
    mute,
  });
}
function mute(b: HTMLElement) { sfx.setMuted(!sfx.muted); b.innerHTML = sfx.muted ? ICON.mute : ICON.loud; }
function maps() {
  setMode('maps');
  screen('sheet', `
    <div class="bar top"><button class="round" data-do="back" aria-label="Back">${ICON.back}</button><h2>Maps</h2><span class="gap"></span>${purse()}</div>
    <div class="maps">${MAPS.map((m, i) => `<button class="map${i === save.open ? ' next' : ''}" style="--c:${THEMES[m.world].wall}" data-do="go" data-i="${i}" ${i > save.open ? 'disabled' : ''}><b>${i + 1}</b><small>${m.name}</small>${stars(save.stars[i] ?? 0)}</button>`).join('')}</div>`, { back: title, go: (b) => start(Number(b.dataset.i)) });
  el.panel.querySelector('.next')?.scrollIntoView({ block: 'center' });
}
let shelf = 0;
function garage() {
  if (mode !== 'garage') {
    shelf = Math.max(0, BIKES.findIndex((b) => b.id === save.bike));
    loadMap(map);
    fx.clear();
    ride.st.x = ride.track.checks[0].x;
  }
  setMode('garage');
  const b = BIKES[shelf];
  putBike(b);
  const c = ride.track.checks[0];
  bike.group.position.set(c.x, c.y, c.z);
  const have = save.bikes.includes(b.id);
  const pct = (v: number, lo: number, hi: number) => `${Math.round(25 + (75 * (v - lo)) / (hi - lo))}%`;
  screen('garage', `
    <div class="bar"><button class="round" data-do="back" aria-label="Back">${ICON.back}</button><h2>Garage</h2><span class="gap"></span>${purse()}</div>
    <div class="mid2"><button class="round" data-do="prev" aria-label="Previous bike">${ICON.back}</button><button class="round" data-do="next" aria-label="Next bike">${ICON.next}</button></div>
    <div class="foot"><h2>${b.name}</h2>
      <div class="meters"><span>Speed</span><i style="--v:${pct(b.speed, 22, 24.5)}"></i><span>Power</span><i style="--v:${pct(b.push, 27, 35)}"></i><span>Flips</span><i style="--v:${pct(b.spin, 0.95, 1.25)}"></i></div>
      ${save.bike === b.id ? '<button class="big" disabled>Riding this one</button>' : have ? '<button class="big" data-do="use">Ride this one</button>' : `<button class="big" data-do="buy" ${save.coins < b.cost ? 'disabled' : ''}>${save.coins < b.cost ? `${b.cost - save.coins} more coins` : `Buy for ${b.cost}`}</button>`}
    </div>`, {
    back: () => { putBike(def()); pilot = null; title(); },
    prev: () => { shelf = (shelf + BIKES.length - 1) % BIKES.length; garage(); },
    next: () => { shelf = (shelf + 1) % BIKES.length; garage(); },
    use: () => { save.bike = b.id; store(save); garage(); },
    buy: () => { save.coins -= b.cost; save.bikes.push(b.id); save.bike = b.id; store(save); sfx.win(); garage(); },
  });
}
function start(i: number) {
  loadMap(i);
  hinted = new Set();
  hintLeft = 0;
  el.hint.hidden = true;
  setMode('play');
  pop(MAPS[i].name, `Map ${i + 1}`);
}
function pause() {
  setMode('pause');
  const skip = falls >= 8 && map === save.open && map < MAPS.length - 1;
  screen('card', `<div class="box"><h2>Paused</h2><button class="big" data-do="on">Keep riding</button>
    <div class="buttons"><button class="small" data-do="again">Start over</button>${skip ? '<button class="small" data-do="skip">Skip this map</button>' : ''}<button class="small" data-do="menu">Menu</button><button class="round" data-do="mute" aria-label="Sound">${sfx.muted ? ICON.mute : ICON.loud}</button></div>
    <p class="keys">${touch ? 'Hold GO, tap JUMP, and hold a round arrow in the air to flip.' : 'Right arrow: go. Left arrow: stop, or backflip in the air. Down: front flip. Space: jump. T: TNT. Or hold up to go, and lean with left and right.'}</p></div>`, {
    mute, on: resume, again: () => start(map), skip: () => { save.open = map + 1; store(save); start(map + 1); }, menu: () => { pilot = null; title(); },
  });
}
function resume() { setMode('play'); }
$('#pause').onclick = () => { sfx.unlock(); pause(); };

export function starsFor(i: number, time: number) { const t = times[i]; return time <= t * 1.3 ? 3 : time <= t * 1.75 ? 2 : 1; }
function results() {
  const time = Math.max(1, clock - bonus);
  const n = starsFor(map, time);
  const best = save.best[map];
  const record = best === undefined || best === null || time < best;
  if (record) save.best[map] = Math.round(time * 100) / 100;
  save.stars[map] = Math.max(save.stars[map] ?? 0, n);
  save.coins += coins;
  save.open = Math.max(save.open, Math.min(MAPS.length - 1, map + 1));
  store(save);
  setMode('done');
  const last = map === MAPS.length - 1;
  const next = BIKES.find((b) => !save.bikes.includes(b.id) && b.cost <= save.coins);
  const goal = n < 3 ? `<p>${(times[map] * (n === 2 ? 1.3 : 1.75)).toFixed(1)} seconds gets ${n + 1} stars</p>` : '';
  screen('card', `<div class="box"><h2>${last ? 'You beat all 50 maps!' : n === 3 ? 'Perfect ride!' : 'You made it!'}</h2>${stars(n)}
    <table><tr><td>Time</td><td>${clock.toFixed(1)}</td></tr>${tricks ? `<tr><td>${tricks} ${tricks > 1 ? 'stunts' : 'stunt'}</td><td>-${bonus.toFixed(1)}</td></tr>` : ''}<tr><td>${record ? 'New best' : 'Best'}</td><td>${Math.min(time, record ? time : best).toFixed(1)}</td></tr><tr><td>Coins</td><td>+${coins}</td></tr></table>${goal}
    ${last ? '' : `<button class="big" data-do="next">Next map</button>`}
    <div class="buttons"><button class="small" data-do="again">Ride again</button>${next ? '<button class="small" data-do="garage">New bike!</button>' : ''}<button class="small" data-do="menu">Menu</button></div></div>`, {
    next: () => start(map + 1), again: () => start(map), garage, menu: () => { pilot = null; title(); },
  });
  for (let i = 0; i < n; i++) setTimeout(() => sfx.star(i), 250 + i * 300);
}

// ---------- size and speed
/** From prettiest to fastest. Slow phones and laptops move down until the game runs smoothly. */
const LEVELS: { ratio: number; glow: boolean; shadow: boolean; plain?: boolean }[] = [
  { ratio: 2, glow: true, shadow: true }, { ratio: 1.25, glow: true, shadow: true }, { ratio: 1, glow: false, shadow: true },
  { ratio: 0.75, glow: false, shadow: false }, { ratio: 0.6, glow: false, shadow: false, plain: true }, { ratio: 0.4, glow: false, shadow: false, plain: true },
];
const QUALITY = 'motorcycle-run-quality';
// starts one step prettier than last time, in case that was only a busy moment
let level = Math.max(0, Math.min(LEVELS.length - 1, savedLevel()) - 1);
let ratio = 1;
function savedLevel() { try { return Number(localStorage.getItem(QUALITY)) || 0; } catch { return 0; } }
function quality() {
  const q = LEVELS[level];
  ratio = Math.min(devicePixelRatio, q.ratio);
  post.on = q.glow;
  sun.castShadow = q.shadow;
  if (q.plain) plain(scene);
  resize();
}
function resize() {
  const w = innerWidth;
  const h = innerHeight;
  renderer.setPixelRatio(ratio);
  renderer.setSize(w, h, false);
  post.size(w, h, ratio);
  camera.aspect = w / h;
  camera.fov = camera.aspect < 1 ? 60 : camera.aspect > 1.9 ? 42 : 48;
  camera.updateProjectionMatrix();
  fx.view(h * ratio, camera.fov);
  cut = true;
}
addEventListener('resize', resize);
let slow = 0;
function tune(dt: number) {
  // a pause this long is loading, not a slow picture
  if (dt > 0.6) return;
  slow = dt > 0.026 ? slow + dt : Math.max(0, slow - dt * 0.6);
  if (slow < 1.2 || level === LEVELS.length - 1) return;
  slow = 0;
  // really slow: skip a step
  level = Math.min(LEVELS.length - 1, level + (dt > 0.07 ? 2 : 1));
  try { localStorage.setItem(QUALITY, String(level)); } catch { /* finds out again next time */ }
  quality();
}

putBike(def());
quality();
if (STEPPED) {
  Object.assign(window, { game: {
    scene, renderer, camera, start, title, maps, garage, frame, pause, save, results, Pilot,
    auto: () => (pilot = new Pilot(ride)), held, draw: () => post.render(scene, camera),
    get ride() { return ride; }, get mode() { return mode; }, cut: () => (cut = true), info: () => { renderer.info.autoReset = false; renderer.info.reset(); post.render(scene, camera); return renderer.info.render; }, el,
    put: (x: number, t: number, v: number) => { const st = ride.st; ride.track.strips.forEach((q, i) => q.pts.forEach((p, k) => { if (Math.abs(p.x - x) < 0.13 && !p.loop) { st.strip = i; st.s = k * 0.25; } })); Object.assign(st, { mode: 'ground', v, t }); const p = ride.pt(st.strip, st.s); Object.assign(st, { x: p.x, y: p.y, z: p.z, ang: p.a }); cut = true; },
    jumpTo: (x: number) => { let k = 0; ride.track.checks.forEach((c, i) => { if (c.x <= x) k = i; }); ride.st.check = k; ride.respawn(); cut = true; },
  } });
  title();
  $('#loading').hidden = true;
} else {
  title();
  let last = performance.now();
  renderer.setAnimationLoop((now: number) => {
    const real = (now - last) / 1000;
    // slow computers see fewer pictures, but the bike still goes at full speed
    const dt = Math.min(0.15, real);
    last = now;
    frame(dt);
    post.render(scene, camera);
    $('#loading').hidden = true;
    if (!document.hidden) tune(real);
  });
}

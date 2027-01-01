// After the launch you fly the rocket yourself. From Earth you first steer it
// around the sky; press "Outer space" to blast up into space, where you can fly
// to the Sun, the Moon and the planets and land on them. Each one you land on
// has a treasure chest that unlocks a building area there, so you can design
// and launch your next rocket from that planet. Near the Sun you pick
// "Dramatic" (crash all the way to the farthest planet) or "Land safely".
// W (or the W button) asks "Do you really want to fly?" and takes you back to
// the planet you built the rocket on.
// Land on every planet and a black hole appears. Fly into it and it takes you
// to the dragon land (dragons.ts).

import { sfx } from './audio';
import { crew, type Other } from './crew';
import { icon } from './icons';
import { boulder, cloud as softCloud, fillOf, fire, glow, mountains, solid, tree } from './real';
import { rocketSvg, type Design } from './rocket';
import { drawDeepSpace, drawPlanet, holeDisc } from './scene';

interface Planet {
  name: string;
  x: number;
  y: number;
  r: number;
  color: string;
  dark: string;
  ring?: boolean;
  say: string;
}

const PLANETS: Planet[] = [
  { name: 'the Sun', x: 0, y: 0, r: 260, color: '#ffd23f', dark: '#ff7b1c', say: 'Sooo hot! 🔥 Don’t stay too long!' },
  { name: 'Mercury', x: 620, y: -260, r: 40, color: '#b9b2a8', dark: '#7d756b', say: 'Mercury is the closest planet to the Sun.' },
  { name: 'Venus', x: -560, y: 760, r: 62, color: '#f2c879', dark: '#c48a3a', say: 'Venus is cloudy and super hot.' },
  { name: 'Earth', x: 1300, y: 300, r: 70, color: '#3f8cff', dark: '#2a9a4a', say: 'Home sweet home! 🌍' },
  { name: 'the Moon', x: 1500, y: 40, r: 28, color: '#e3e3e3', dark: '#a8a8a8', say: 'Boing! You can jump really high on the Moon.' },
  { name: 'Mars', x: -1300, y: -900, r: 50, color: '#e0643a', dark: '#9c3a1d', say: 'Mars is red and dusty.' },
  { name: 'Jupiter', x: 2300, y: -1500, r: 150, color: '#e2b98a', dark: '#b07a4a', say: 'Jupiter is the biggest planet of all!' },
  { name: 'Saturn', x: -2600, y: 1500, r: 120, color: '#f0d9a0', dark: '#c8a860', ring: true, say: 'Look at those rings!' },
  { name: 'Uranus', x: 3200, y: 1700, r: 90, color: '#9ee6ee', dark: '#5fb6c4', say: 'Uranus is icy and spins on its side.' },
  { name: 'Neptune', x: -3400, y: -2200, r: 88, color: '#3d64e0', dark: '#2a3d9a', say: 'Neptune is very cold and very windy.' },
];

/** More places, two for each dragon land you beat. */
export const FAR: Planet[] = [
  { name: 'Io', x: 2560, y: -1180, r: 34, color: '#e8d25a', dark: '#a88420', say: 'Io has more volcanoes than any other place we know! 🌋' },
  { name: 'Europa', x: 1960, y: -1900, r: 32, color: '#dfe9f2', dark: '#8fa6ba', say: 'There’s a whole ocean under Europa’s ice.' },
  { name: 'Titan', x: -2250, y: 1960, r: 44, color: '#e0a24a', dark: '#8c5c1c', say: 'Titan is Saturn’s biggest moon, with lakes and thick orange air.' },
  { name: 'Ceres', x: 200, y: -1500, r: 28, color: '#9a948c', dark: '#5e5952', say: 'Ceres lives in the asteroid belt with millions of space rocks.' },
  { name: 'Triton', x: -3720, y: -1750, r: 34, color: '#e8d2d8', dark: '#a08a94', say: 'Triton goes around Neptune backwards!' },
  { name: 'Pluto', x: -900, y: -3600, r: 36, color: '#d8c0a2', dark: '#8a6c50', say: 'Pluto has a big heart made of ice. ❤️' },
  { name: 'Eris', x: 4300, y: -300, r: 36, color: '#dfe4ea', dark: '#98a2ae', say: 'One year on Eris takes 558 Earth years!' },
  { name: 'Planet Emerald', x: 2000, y: 3900, r: 80, color: '#4fc46a', dark: '#1e7a3a', say: 'A green planet around another star. Nobody has ever been here!' },
  { name: 'Planet Ember', x: -1800, y: 3900, r: 74, color: '#ff7a3a', dark: '#8a2410', say: 'The ground glows here. Hot feet! 🔥' },
  { name: 'Planet Frost', x: -4700, y: 300, r: 86, color: '#dff2ff', dark: '#7fb0d8', say: 'So much snow! You could make the biggest snowball ever. ⛄' },
  { name: 'Planet Dune', x: 4700, y: -2700, r: 92, color: '#e8bf6e', dark: '#a87a2c', say: 'Sand, sand and more sand.' },
  { name: 'Planet Iron', x: 700, y: -4600, r: 78, color: '#a9b4be', dark: '#5a646e', say: 'This whole planet is metal. Clang! 🔔' },
  { name: 'Planet Violet', x: -3500, y: -4300, r: 100, color: '#a86af0', dark: '#5a2aa0', say: 'Everything is purple. Even the wind!' },
  { name: 'Planet Gold', x: 4200, y: 4300, r: 110, color: '#ffcf4a', dark: '#a87810', say: 'A planet made of GOLD! 👑' },
];
export const farPlaces = (wins: number): Planet[] => FAR.slice(0, wins * 2);

/** Coins in each planet's treasure chest. The far places hold more. */
export const chestCoins = (name: string): number => {
  const i = FAR.findIndex((p) => p.name === name);
  return i < 0 ? 3 : 8 + i * 2;
};

const SUN = PLANETS[0];
const EARTH = PLANETS[3];
/** The farthest planet from the Sun, where a dramatic crash ends up. */
const FARTHEST = PLANETS.reduce((a, b) => (Math.hypot(b.x, b.y) > Math.hypot(a.x, a.y) ? b : a));

/** "the Sun" -> "The Sun", for the start of a sentence or a label. */
export const nice = (name: string) => name.replace(/^the /, 'The ');

export interface FlightOpts {
  /** The planet the rocket was built and launched on. */
  base: string;
  /** Planets whose treasure chest has been opened. */
  unlocked: ReadonlySet<string>;
  onUnlock(name: string): void;
  onBuildHere(name: string): void;
  onExit(): void;
  /** True once the black hole has appeared (you landed on every planet). */
  blackHole: boolean;
  onAllPlanets(): void;
  onBlackHole(): void;
  /** Speed upgrade level. */
  speed: number;
  /** Dragon kings beaten: each one shows two more places. */
  wins: number;
  /** The dragon land the black hole goes to. */
  land: string;
  onStar(): void;
  onLand(name: string): void;
}

/** Where the black hole sits, away from every planet. */
const HOLE = { x: 600, y: 2500, r: 90 };

function svgImage(svg: string): HTMLImageElement {
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  return img;
}

export function startFlight(root: HTMLElement, design: Design, opts: FlightOpts): () => void {
  const places = [...PLANETS, ...farPlaces(opts.wins)];
  const basePlanet = places.find((p) => p.name === opts.base) ?? EARTH;
  root.innerHTML = `
    <canvas class="fly" id="fly"></canvas>
    <div class="fly-top"><div class="visited" id="visited"></div></div>
    <p class="bubble fly-say" id="flySay">Steer your rocket! Drag on the screen (or use the arrow keys).</p>
    <div class="fly-choices">
      <button class="go chest-btn" id="chest" hidden>🎁 Open the chest <kbd>E</kbd></button>
      <button class="go build-btn" id="build" hidden>🏗️ Build rockets here</button>
      <button class="go dramatic-btn" id="dramatic" hidden>😱 Dramatic!</button>
      <button class="go safe-btn" id="safe" hidden>🛬 Land safely</button>
    </div>
    <div class="fly-btns">
      <button class="wbtn" id="wbtn"><b>W</b> Go home</button>
      <button class="go space-btn" id="spaceBtn">🌌 Outer space</button>
      <button class="go space-btn" id="takeoff" hidden>🚀 Take off</button>
    </div>
    <div class="ask" id="ask" hidden><div class="ask-card">
      <p>Do you really want to fly back to <b>${nice(basePlanet.name)}</b>?</p>
      <div class="row"><button class="go no" id="askNo">No</button><button class="go" id="askYes">Yes, fly!</button></div>
    </div></div>`;
  const canvas = root.querySelector<HTMLCanvasElement>('#fly')!;
  const g = canvas.getContext('2d')!;
  const say = root.querySelector<HTMLElement>('#flySay')!;
  const visitedEl = root.querySelector<HTMLElement>('#visited')!;
  const spaceBtn = root.querySelector<HTMLButtonElement>('#spaceBtn')!;
  const takeoffBtn = root.querySelector<HTMLButtonElement>('#takeoff')!;
  const btn = (id: string) => root.querySelector<HTMLButtonElement>(`#${id}`)!;
  const chestBtn = btn('chest');
  const buildBtn = btn('build');
  const dramaticBtn = btn('dramatic');
  const safeBtn = btn('safe');
  const ask = root.querySelector<HTMLElement>('#ask')!;

  const look: Design = { ...design };
  const still = svgImage(rocketSvg(look, { engineIn: true, batteries: 2 }));
  const fire = svgImage(rocketSvg(look, { engineIn: true, batteries: 2, flame: true }));

  let mode: 'sky' | 'warp' | 'space' | 'crash' | 'suck' = 'sky';
  let hole = opts.blackHole;
  let suckT = 0;
  let holeSpin = 0;
  let crashT = 0;
  let nearSun = false;
  let warpT = 0;
  // Rocket position and speed in world units (sky: y goes up as negative).
  let x = 0;
  let y = -300;
  let vx = 0;
  let vy = -6;
  let angle = 0; // 0 = nose up
  let landed: Planet | null = null;
  let ignore: Planet | null = null;
  const visited = new Set<string>();
  let flame = 0;

  // Controls: drag like a joystick, or arrow keys.
  const stick = { x: 0, y: -1, on: false };
  let dragFrom: { x: number; y: number } | null = null;
  const keys = new Set<string>();

  const onDown = (e: PointerEvent) => {
    dragFrom = { x: e.clientX, y: e.clientY };
  };
  const onMove = (e: PointerEvent) => {
    if (!dragFrom) return;
    const dx = e.clientX - dragFrom.x;
    const dy = e.clientY - dragFrom.y;
    const len = Math.hypot(dx, dy);
    if (len < 8) return;
    const k = Math.min(1, len / 70);
    stick.x = (dx / len) * k;
    stick.y = (dy / len) * k;
    stick.on = true;
  };
  const onUp = () => {
    dragFrom = null;
    stick.on = false;
  };
  canvas.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);

  const onKey = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    if (e.type === 'keydown' && k === 'w') {
      askHome();
      return;
    }
    if (e.type === 'keydown' && k === 'e' && ask.hidden) {
      if (!chestBtn.hidden) chestBtn.click();
      return;
    }
    if (e.type === 'keydown' && !ask.hidden) {
      if (k === 'escape' || k === 'n') ask.hidden = true;
      if (k === 'enter' || k === 'y') exit();
      return;
    }
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
      e.preventDefault();
      if (e.type === 'keydown') keys.add(k);
      else keys.delete(k);
    }
    if (e.type === 'keydown' && (k === ' ' || k === 'enter')) {
      if (mode === 'sky') goSpace();
      else if (landed) takeOff();
    }
  };
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKey);

  function input(): { x: number; y: number; on: boolean } {
    let kx = 0;
    let ky = 0;
    if (keys.has('arrowleft')) kx -= 1;
    if (keys.has('arrowright')) kx += 1;
    if (keys.has('arrowup')) ky -= 1;
    if (keys.has('arrowdown')) ky += 1;
    if (kx || ky) {
      const l = Math.hypot(kx, ky);
      return { x: kx / l, y: ky / l, on: true };
    }
    return stick;
  }

  function goSpace(): void {
    if (mode !== 'sky') return;
    sfx.boom();
    mode = 'warp';
    warpT = 0;
    spaceBtn.hidden = true;
    say.textContent = 'To outer space!';
  }

  function takeOff(): void {
    if (!landed) return;
    sfx.plug();
    const p = landed;
    const a = Math.atan2(y - p.y, x - p.x);
    vx = Math.cos(a) * 5;
    vy = Math.sin(a) * 5;
    ignore = p;
    landed = null;
    takeoffBtn.hidden = true;
    chestBtn.hidden = true;
    buildBtn.hidden = true;
    say.textContent = hole && PLANETS.every((p) => visited.has(p.name))
      ? 'Follow the arrow to the black hole… if you dare! 🌀'
      : hole
        ? 'Where next? Follow the arrow to a planet, or to the black hole! 🌀'
        : 'Where next? Follow the arrow to a new planet!';
  }
  spaceBtn.addEventListener('click', goSpace);
  takeoffBtn.addEventListener('click', takeOff);

  function askHome(): void {
    sfx.tap();
    ask.hidden = false;
  }
  btn('askNo').addEventListener('click', () => {
    sfx.tap();
    ask.hidden = true;
  });
  btn('askYes').addEventListener('click', () => exit());

  chestBtn.addEventListener('click', () => {
    if (!landed) return;
    sfx.coin();
    sfx.ready();
    opts.onUnlock(landed.name);
    chestBtn.hidden = true;
    say.textContent = `🎁 Treasure! +${chestCoins(landed.name)} R, and a building area on ${landed.name}. Now you can build rockets here!`;
    showBuild();
  });
  buildBtn.addEventListener('click', () => {
    if (!landed || gone) return;
    sfx.tap();
    const name = landed.name;
    stop();
    opts.onBuildHere(name);
  });
  function showBuild(): void {
    buildBtn.hidden = !landed || !opts.unlocked.has(landed.name) || landed.name === opts.base;
  }

  function sunChoice(show: boolean): void {
    if (show === nearSun) return;
    nearSun = show;
    dramaticBtn.hidden = safeBtn.hidden = !show;
    if (show) {
      sfx.beep();
      say.textContent = 'You’re close to the Sun! Dramatic, or land safely?';
    }
  }
  dramaticBtn.addEventListener('click', () => {
    if (mode !== 'space' || landed) return;
    sunChoice(false);
    mode = 'crash';
    crashT = 0;
    sfx.boom();
    say.textContent = 'DRAMATIC! 💥';
    root.classList.add('shake');
  });
  safeBtn.addEventListener('click', () => {
    if (mode !== 'space' || landed) return;
    sunChoice(false);
    land(SUN);
  });

  let gone = false;
  function exit(): void {
    if (gone) return;
    sfx.tap();
    stop();
    opts.onExit();
  }
  btn('wbtn').addEventListener('click', askHome);

  function land(p: Planet): void {
    landed = p;
    const a = Math.atan2(y - p.y, x - p.x);
    x = p.x + Math.cos(a) * (p.r + 34);
    y = p.y + Math.sin(a) * (p.r + 34);
    vx = vy = 0;
    angle = a + Math.PI / 2;
    const isNew = !visited.has(p.name);
    visited.add(p.name);
    if (isNew) sfx.ready();
    else sfx.plug();
    say.textContent = `You landed on ${p.name}! ${p.say}`;
    opts.onLand(p.name);
    if (!hole && isNew && PLANETS.every((q) => visited.has(q.name))) {
      say.textContent = `${nice(p.name)}! You landed on every planet! 🏆 Whoa… a BLACK HOLE appeared! Take off and follow the arrow. 🌀`;
      hole = true;
      opts.onAllPlanets();
      sfx.boom();
    }
    if (!opts.unlocked.has(p.name)) say.textContent += ' There’s a treasure chest here!';
    takeoffBtn.hidden = false;
    chestBtn.hidden = opts.unlocked.has(p.name);
    showBuild();
    drawVisited();
  }

  function drawVisited(): void {
    visitedEl.innerHTML =
      mode === 'sky'
        ? ''
        : `<span>${visited.size}/${places.length}</span>` +
          places.map(
            (p) =>
              `<i class="${visited.has(p.name) ? 'on' : ''}" style="--c:${p.color}" title="${p.name}"></i>`,
          ).join('');
  }

  // Stars for space, made once.
  const stars = Array.from({ length: 220 }, () => ({
    x: Math.random() * 4000 - 2000,
    y: Math.random() * 4000 - 2000,
    z: 0.2 + Math.random() * 0.8,
  }));
  const clouds = Array.from({ length: 40 }, () => ({
    x: Math.random() * 3000 - 1500,
    y: -200 - Math.random() * 6000,
    s: 0.6 + Math.random() * 0.9,
  }));

  // Star coins floating in space: fly through them. They come back on the next flight.
  const coins = Array.from({ length: 24 }, () => {
    const p = places[Math.floor(Math.random() * places.length)];
    const a = Math.random() * Math.PI * 2;
    const d = p.r + 170 + Math.random() * 420;
    return { x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d };
  });

  let raf = 0;
  let last = performance.now();

  function frame(now: number): void {
    const dt = Math.min(2.5, (now - last) / 16.67);
    last = now;
    const dpr = devicePixelRatio || 1;
    const W = innerWidth;
    const H = innerHeight;
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);

    const inp = input();
    const thrust = inp.on && !landed;
    if (mode === 'sky' || mode === 'space') {
      if (!landed) {
        const max = (mode === 'sky' ? 7 : 9) * (1 + 0.3 * Math.min(3, opts.speed) + 0.14 * Math.max(0, opts.speed - 3));
        // Near the Sun the rocket slows down and waits for you to pick a button.
        const drift = nearSun ? 0.85 : 0.995;
        const tx = inp.on ? inp.x * max : vx * drift;
        const ty = inp.on ? inp.y * max : vy * drift;
        vx += (tx - vx) * 0.06 * dt;
        vy += (ty - vy) * 0.06 * dt;
        x += vx * dt;
        y += vy * dt;
        if (Math.hypot(vx, vy) > 0.4) {
          const want = Math.atan2(vy, vx) + Math.PI / 2;
          let d = want - angle;
          while (d > Math.PI) d -= Math.PI * 2;
          while (d < -Math.PI) d += Math.PI * 2;
          angle += d * Math.min(1, 0.15 * dt);
        }
      } else if (inp.on) {
        // Pushing away from the planet takes off too.
        const a = Math.atan2(y - landed.y, x - landed.x);
        if (inp.x * Math.cos(a) + inp.y * Math.sin(a) > 0.5) takeOff();
      }
    }
    flame += ((thrust || mode === 'warp' ? 1 : 0.35) - flame) * 0.2;
    crew.set({ where: mode === 'sky' || mode === 'warp' ? 'sky' : 'space', x, y, a: angle });
    crew.ease(dt);

    if (mode === 'sky') {
      if (y > -120) {
        y = -120;
        vy = Math.min(vy, 0);
      }
      drawSky(W, H);
    } else if (mode === 'warp') {
      warpT += dt / 90;
      y -= 30 * dt;
      angle += (0 - angle) * 0.1;
      if (warpT >= 1) {
        mode = 'space';
        x = EARTH.x;
        y = EARTH.y - EARTH.r - 60;
        vx = 0;
        vy = -3;
        angle = 0;
        visited.clear();
        ignore = EARTH;
        say.textContent = hole
          ? 'You’re in outer space! Land on every planet, or fly into the black hole to ' + opts.land + '! 🌀'
          : 'You’re in outer space! Fly to a planet and land on it.';
        drawVisited();
      }
      drawSky(W, H);
    } else if (mode === 'crash') {
      crashT += dt / 60;
      angle += 0.5 * dt;
      x += vx * dt;
      y += vy * dt;
      if (crashT >= 1.6) {
        root.classList.remove('shake');
        mode = 'space';
        const a = Math.atan2(FARTHEST.y, FARTHEST.x);
        x = FARTHEST.x + Math.cos(a) * FARTHEST.r;
        y = FARTHEST.y + Math.sin(a) * FARTHEST.r;
        land(FARTHEST);
        sfx.boom();
        say.textContent = `CRASH! 💥 You crashed all the way to ${FARTHEST.name}, the farthest planet from the Sun!` +
          (opts.unlocked.has(FARTHEST.name) ? '' : ' There’s a treasure chest here!');
      }
      drawSpace(W, H);
      const k = Math.min(1, crashT / 1.6);
      g.fillStyle = `rgba(255,${Math.round(160 - k * 100)},40,${(Math.sin(crashT * 20) * 0.5 + 0.5) * 0.5 * (1 - k * 0.5)})`;
      g.fillRect(0, 0, W, H);
    } else if (mode === 'suck') {
      suckT += dt / 60;
      // Spiral into the middle.
      const a = Math.atan2(y - HOLE.y, x - HOLE.x) + 0.12 * dt;
      const d = Math.max(0, Math.hypot(x - HOLE.x, y - HOLE.y) - 1.2 * dt);
      x = HOLE.x + Math.cos(a) * d;
      y = HOLE.y + Math.sin(a) * d;
      angle += 0.4 * dt;
      drawSpace(W, H);
      if (suckT >= 2.4 && !gone) {
        root.classList.remove('shake');
        stop();
        opts.onBlackHole();
        return;
      }
    } else {
      // Landing: touch a planet.
      if (!landed) {
        const ds = Math.hypot(x - SUN.x, y - SUN.y);
        if (ignore === SUN && ds > SUN.r + 300) ignore = null;
        if (ds < SUN.r + 220 && ignore !== SUN) sunChoice(true);
        else if (ds > SUN.r + 300) sunChoice(false);
        if (ds < SUN.r + 40) {
          // Too close: the Sun pushes you back until you pick a button.
          const a = Math.atan2(y - SUN.y, x - SUN.x);
          x = SUN.x + Math.cos(a) * (SUN.r + 40);
          y = SUN.y + Math.sin(a) * (SUN.r + 40);
          vx = Math.cos(a) * 2;
          vy = Math.sin(a) * 2;
        }
        if (hole) {
          const dh = Math.hypot(x - HOLE.x, y - HOLE.y);
          if (dh < HOLE.r + 30) {
            mode = 'suck';
            suckT = 0;
            sunChoice(false);
            sfx.boom();
            say.textContent = 'AAAH! The black hole is pulling you in! 🌀';
            root.classList.add('shake');
            spaceBtn.hidden = takeoffBtn.hidden = chestBtn.hidden = buildBtn.hidden = true;
          } else if (dh < HOLE.r + 260) {
            // It pulls on you when you get close.
            vx += ((HOLE.x - x) / dh) * 0.12 * dt;
            vy += ((HOLE.y - y) / dh) * 0.12 * dt;
          }
        }
        for (let i = coins.length - 1; i >= 0; i--) {
          if (Math.hypot(x - coins[i].x, y - coins[i].y) > 60) continue;
          coins.splice(i, 1);
          sfx.coin();
          opts.onStar();
        }
        for (const p of places) {
          if (mode !== 'space') break;
          if (p === SUN) continue;
          const d = Math.hypot(x - p.x, y - p.y);
          if (p === ignore) {
            if (d > p.r + 120) ignore = null;
            continue;
          }
          if (d < p.r + 40) {
            land(p);
            break;
          }
        }
      }
      drawSpace(W, H);
    }

    // The rocket, always in the middle of the screen.
    const img = flame > 0.5 ? fire : still;
    if (img.complete && img.naturalWidth) {
      const h = Math.min(150, H * 0.2) * (mode === 'suck' ? Math.max(0.05, 1 - suckT / 2.4) : 1);
      const w = (h * 128) / 300;
      g.save();
      g.translate(W / 2, H / 2);
      g.rotate(angle);
      g.drawImage(img, -w / 2, -h * 0.45, w, h);
      g.restore();
    }

    if (mode === 'warp') {
      g.fillStyle = `rgba(255,255,255,${Math.max(0, 1 - Math.abs(warpT - 0.85) * 6)})`;
      g.fillRect(0, 0, W, H);
    }
    if (mode === 'suck' && suckT > 1.6) {
      g.fillStyle = `rgba(20,0,40,${Math.min(1, (suckT - 1.6) / 0.8)})`;
      g.fillRect(0, 0, W, H);
    }

    raf = requestAnimationFrame(frame);
  }

  function drawSky(W: number, H: number): void {
    const alt = Math.max(0, -y);
    const k = Math.min(1, alt / 7000 + (mode === 'warp' ? warpT : 0));
    const top = mix([93, 182, 255], [6, 10, 36], k);
    const bot = mix([191, 230, 255], [35, 48, 107], k);
    const grd = g.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, top);
    grd.addColorStop(1, bot);
    g.fillStyle = grd;
    g.fillRect(0, 0, W, H);
    const cx = W / 2 - x;
    const cy = H / 2 - y;
    // Hills far away and the ground with the launch pad on it.
    if (cy < H + 260) {
      g.save();
      g.beginPath();
      g.rect(0, 0, W, cy + 4);
      g.clip();
      mountains(g, W, cy + 8, 150, x * 0.08, 3, 0.25, 0.6, '#a9c6da');
      g.restore();
      for (let i = Math.floor(-cx / 90) - 1; i <= (W - cx) / 90 + 1; i++) {
        const s = Math.abs(Math.sin(i * 12.9)) * 60;
        if (Math.abs(i) > 1) tree(g, i * 90 + cx + s, cy + 6, 60 + s * 0.7, Math.abs(i) % 6, i % 3 ? 'broad' : 'pine', 0.15);
      }
      g.fillStyle = fillOf(g, 'grass', cx, cy, 240, '#6f9a48');
      g.fillRect(0, cy, W, H);
      const dusk = g.createLinearGradient(0, cy, 0, cy + 300);
      dusk.addColorStop(0, 'rgba(255,244,190,0.22)');
      dusk.addColorStop(1, 'rgba(10,24,6,0.6)');
      g.fillStyle = dusk;
      g.fillRect(0, cy, W, H);
      const base = new Path2D();
      base.roundRect(cx - 70, cy - 4, 140, 12, 3);
      solid(g, base, fillOf(g, 'concrete', cx, cy, 90), 4);
      for (const [a, b] of [[-30, 0], [30, 0], [0, 0]]) {
        const l = new Path2D();
        l.moveTo(cx - 3 + b, cy - 50);
        l.lineTo(cx + 3 + b, cy - 50);
        l.lineTo(cx + a + 4, cy);
        l.lineTo(cx + a - 4, cy);
        l.closePath();
        solid(g, l, '#7d868f', 2.4, 0.2);
      }
      const top = new Path2D();
      top.roundRect(cx - 26, cy - 56, 52, 8, 2);
      solid(g, top, fillOf(g, 'metal', cx, cy, 60), 3);
      boulder(g, cx - 130, cy + 10, 24, 14, 2);
      boulder(g, cx + 160, cy + 12, 30, 16, 4);
    }
    for (const c of clouds) {
      const sx = (((c.x + cx) % (W + 300)) + W + 300) % (W + 300) - 150;
      const sy = c.y + cy;
      if (sy < -110 || sy > H + 110) continue;
      softCloud(g, sx, sy, 190 * c.s, k > 0.6 ? '#9fb0d0' : '#ffffff', k > 0.6 ? '#3a4668' : '#a3b6c9', Math.round(c.s * 10), 0.95);
    }
  }

  function drawSpace(W: number, H: number): void {
    drawDeepSpace(g, W, H, -x * 0.12, -y * 0.12);
    for (const s of stars) {
      const sx = ((((s.x - x * s.z * 0.3) % 2000) + 2000) % 2000) * (W / 2000) * 1.2;
      const sy = ((((s.y - y * s.z * 0.3) % 2000) + 2000) % 2000) * (H / 2000) * 1.2;
      if (s.z > 0.9) glow(g, sx, sy, 9, s.x > 0 ? '#bcd4ff' : '#ffe2b8', 0.55);
      g.fillStyle = `rgba(255,255,255,${0.35 + s.z * 0.6})`;
      g.beginPath();
      g.arc(sx, sy, 0.5 + s.z * 0.8, 0, Math.PI * 2);
      g.fill();
    }
    const cx = W / 2 - x;
    const cy = H / 2 - y;
    if (hole) drawHole(HOLE.x + cx, HOLE.y + cy, W, H);
    for (const c of coins) {
      const px = c.x + cx;
      const py = c.y + cy;
      if (px < -40 || px > W + 40 || py < -40 || py > H + 40) continue;
      glow(g, px, py, 30, '#ffe08a', 0.6);
      icon(g, '⭐', px, py + Math.sin(performance.now() / 400 + c.x) * 4, 30);
    }
    for (const p of places) {
      const px = p.x + cx;
      const py = p.y + cy;
      if (px < -p.r * 2 || px > W + p.r * 2 || py < -p.r * 2 || py > H + p.r * 2) continue;
      drawPlanet(g, p.name, px, py, p.r, p.color, p.dark, Math.min(2, devicePixelRatio || 1));
      if (visited.has(p.name)) {
        icon(g, '🚩', px, py - p.r - Math.max(20, p.r * 0.5) * 0.36, Math.max(20, p.r * 0.5));
      }
      g.font = "20px 'Lilita One', system-ui, sans-serif";
      g.textAlign = 'center';
      g.lineWidth = 4;
      g.strokeStyle = '#070b22';
      const label = p.name.replace(/^the /, 'The ');
      g.strokeText(label, px, py + p.r + 26);
      g.fillStyle = '#fff';
      g.fillText(label, px, py + p.r + 26);
    }
    drawFriends(cx, cy, W, H);
    // An arrow at the edge pointing to the nearest planet you haven't landed on.
    let best: { name: string; x: number; y: number } | null = null;
    let bd = Infinity;
    const fresh = places.some((p) => !opts.unlocked.has(p.name) && !visited.has(p.name));
    for (const p of places) {
      if (visited.has(p.name) || (hole && fresh && opts.unlocked.has(p.name))) continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    // Once the black hole is there, the arrow points to it, unless there's a
    // place whose treasure chest you haven't opened.
    if (hole && !fresh) best = { name: 'Black hole', ...HOLE };
    if (best && !landed && mode === 'space') {
      const px = best.x + cx;
      const py = best.y + cy;
      const onScreen = px > 0 && px < W && py > 0 && py < H;
      if (!onScreen) {
        const a = Math.atan2(py - H / 2, px - W / 2);
        const rx = W / 2 - 50;
        const ry = H / 2 - 110;
        const t = Math.min(rx / Math.abs(Math.cos(a) || 1e-6), ry / Math.abs(Math.sin(a) || 1e-6));
        const ax = W / 2 + Math.cos(a) * t;
        const ay = H / 2 + Math.sin(a) * t;
        g.save();
        g.translate(ax, ay);
        g.rotate(a);
        g.fillStyle = '#ffcf33';
        g.strokeStyle = '#1d2228';
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(22, 0);
        g.lineTo(-10, -16);
        g.lineTo(-10, 16);
        g.closePath();
        g.fill();
        g.stroke();
        g.restore();
        g.font = "16px 'Lilita One', system-ui, sans-serif";
        g.textAlign = 'center';
        g.fillStyle = '#fff';
        g.fillText(best.name.replace(/^the /, 'The '), ax - Math.cos(a) * 34, ay - Math.sin(a) * 34 + 6);
      }
    }
  }

  // Friends flying in space too: their rockets, or a little dot at the edge.
  const friendImgs = new Map<string, { key: string; img: HTMLImageElement }>();
  function friendImg(o: Other): HTMLImageElement {
    const key = JSON.stringify(o.look);
    let f = friendImgs.get(o.id);
    if (!f || f.key !== key) {
      f = { key, img: svgImage(rocketSvg(o.look, { engineIn: true, batteries: 2, flame: true })) };
      friendImgs.set(o.id, f);
    }
    return f.img;
  }
  function drawFriends(cx: number, cy: number, W: number, H: number): void {
    for (const o of crew.others.values()) {
      if (o.where !== 'space') continue;
      const px = o.rx + cx;
      const py = o.ry + cy;
      const name = o.look.name.trim() || 'Friend';
      if (px > -60 && px < W + 60 && py > -60 && py < H + 60) {
        const img = friendImg(o);
        if (img.complete && img.naturalWidth) {
          const h = Math.min(110, H * 0.15);
          const w = (h * 128) / 300;
          g.save();
          g.translate(px, py);
          g.rotate(o.a);
          g.drawImage(img, -w / 2, -h * 0.45, w, h);
          g.restore();
        }
        g.font = "16px 'Lilita One', system-ui, sans-serif";
        g.textAlign = 'center';
        g.lineWidth = 4;
        g.strokeStyle = '#070b22';
        g.strokeText(name, px, py + 70);
        g.fillStyle = '#fff';
        g.fillText(name, px, py + 70);
      } else {
        const a = Math.atan2(py - H / 2, px - W / 2);
        const rx = W / 2 - 24;
        const ry = H / 2 - 90;
        const t = Math.min(rx / Math.abs(Math.cos(a) || 1e-6), ry / Math.abs(Math.sin(a) || 1e-6));
        g.fillStyle = o.look.color;
        g.strokeStyle = '#fff';
        g.lineWidth = 3;
        g.beginPath();
        g.arc(W / 2 + Math.cos(a) * t, H / 2 + Math.sin(a) * t, 9, 0, Math.PI * 2);
        g.fill();
        g.stroke();
      }
    }
  }

  function drawHole(hx: number, hy: number, W: number, H: number): void {
    const R = HOLE.r;
    if (hx < -R * 4 || hx > W + R * 4 || hy < -R * 4 || hy > H + R * 4) return;
    holeSpin += 0.03;
    const halo = g.createRadialGradient(hx, hy, R * 0.6, hx, hy, R * 3);
    halo.addColorStop(0, 'rgba(170,80,255,0.7)');
    halo.addColorStop(0.5, 'rgba(90,30,200,0.25)');
    halo.addColorStop(1, 'rgba(40,0,120,0)');
    g.fillStyle = halo;
    g.beginPath();
    g.arc(hx, hy, R * 3, 0, Math.PI * 2);
    g.fill();
    // Hot gas swirling round, tilted toward us; the hole hides the far side.
    const disc = holeDisc();
    const layer = (from: number, to: number) => {
      g.save();
      g.beginPath();
      g.rect(hx - R * 3, hy + from * R, R * 6, (to - from) * R);
      g.clip();
      g.translate(hx, hy);
      g.scale(1, 0.42);
      g.rotate(holeSpin);
      g.globalCompositeOperation = 'lighter';
      g.drawImage(disc, -R * 2.5, -R * 2.5, R * 5, R * 5);
      g.restore();
    };
    layer(-3, 0);
    glow(g, hx, hy, R * 1.5, '#ffb45a', 0.9);
    g.fillStyle = '#000';
    g.beginPath();
    g.arc(hx, hy, R, 0, Math.PI * 2);
    g.fill();
    for (const [w, a] of [[9, 0.25], [4, 0.6], [1.6, 1]]) {
      g.strokeStyle = `rgba(255,226,170,${a})`;
      g.lineWidth = w;
      g.beginPath();
      g.arc(hx, hy, R * 1.02, 0, Math.PI * 2);
      g.stroke();
    }
    layer(0, 3);
    g.font = "20px 'Lilita One', system-ui, sans-serif";
    g.textAlign = 'center';
    g.lineWidth = 4;
    g.strokeStyle = '#070b22';
    g.strokeText('Black hole', hx, hy + R * 2.6);
    g.fillStyle = '#fff';
    g.fillText('Black hole', hx, hy + R * 2.6);
  }

  function mix(a: number[], b: number[], k: number): string {
    return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k)).join(',')})`;
  }

  function stop(): void {
    if (gone) return;
    gone = true;
    cancelAnimationFrame(raf);
    canvas.removeEventListener('pointerdown', onDown);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('keyup', onKey);
    root.classList.remove('shake');
  }

  if (basePlanet !== EARTH) {
    // Launched from another planet: no sky, straight into space.
    mode = 'space';
    spaceBtn.hidden = true;
    const a = basePlanet === SUN ? -Math.PI / 2 : Math.atan2(basePlanet.y, basePlanet.x);
    x = basePlanet.x + Math.cos(a) * (basePlanet.r + 70);
    y = basePlanet.y + Math.sin(a) * (basePlanet.r + 70);
    vx = Math.cos(a) * 4;
    vy = Math.sin(a) * 4;
    angle = a + Math.PI / 2;
    ignore = basePlanet;
    say.textContent = `You blasted off from ${basePlanet.name}! Fly to a planet and land on it.`;
  }
  drawVisited();
  raf = requestAnimationFrame(frame);
  return stop;
}

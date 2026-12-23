import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import './style.css';
import { Sfx } from './audio';
import { Ground, type Ctx, type Mode } from './ground';
import { ROLES, teamOf, type Role } from './battle';
import { Chase } from './chase';
import { Input } from './input';
import { gameFinished, gameStarted } from './lab';
import { fresh, load, store, type UpgradeId } from './save';
import { Lift } from './lift';
import { Match } from './match';
import { Post } from './post';
import { Space, type Trip } from './space';
import { deckLight } from './places';
import { arena, BOSS_NAME, COLORS, CRAWL, FINALE, GIANT, MASTER, PLANETS, planetLevel, raidAgain, RAIDERS, RAIDS, UPGRADES, VALLEY, type GroundDef } from './story';
import { Training } from './training';
import { ICON, Ui } from './ui';

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const sfx = new Sfx();
const ui = new Ui(sfx);
const input = new Input(canvas);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const post = new Post(renderer);
const pm = new THREE.PMREMGenerator(renderer);
const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;

const ctx: Ctx = { input, sfx, ui, save: load(), env, deckEnv: pm.fromScene(deckLight(), 0.03).texture };
let mode: Mode;
let paused = true;
let ratio = Math.min(devicePixelRatio, matchMedia('(pointer: coarse)').matches ? 1.6 : 2);

function size() {
  renderer.setPixelRatio(ratio);
  renderer.setSize(innerWidth, innerHeight, false);
  post.size(innerWidth, innerHeight, ratio);
  mode?.resize(innerWidth, innerHeight);
}
addEventListener('resize', size);

function use(m: Mode) {
  mode?.dispose();
  mode = m;
  m.resize(innerWidth, innerHeight);
}
function play() {
  input.reset();
  input.enabled = true;
  paused = false;
  ui.hud(true);
}
function freeze() {
  input.enabled = false;
  input.reset();
  paused = true;
  sfx.hum(0);
}

/** Black out, swap what's on screen, and carry on. */
async function change(make: () => Mode, begin?: () => void) {
  input.enabled = false;
  await ui.fade(true);
  ui.hud(false);
  freeze();
  use(make());
  play();
  begin?.();
  await ui.fade(false);
}

// ---------- the story, one chapter after another ----------

function next(): Promise<void> {
  const s = ctx.save;
  if (s.chapter === 'train') return change(training, () => (mode as Training).start());
  if (s.chapter === 'valley') return fight(VALLEY, afterValley, () => ui.say(MASTER, 'Robots are coming! Fight your way to your spaceship!', 6));
  if (s.chapter === 'space' && s.raids > s.chases) {
    return chase(s.chases, () => {
      s.chases++;
      store(s);
      void next();
    });
  }
  if (s.chapter === 'space') return fly({ kind: 'raid', n: s.raids }, () => fight(RAIDS[s.raids], () => void afterRaid()));
  if (s.chapter === 'giant') return fly({ kind: 'giant' }, () => fight(GIANT, () => void afterChambu()));
  if (s.planets >= 10 && !s.finale) return fly({ kind: 'giant', again: true }, () => fight(FINALE, () => void afterFinale()));
  return fly({ kind: 'planets' }, (i) => fight(planetLevel(i), () => void afterPlanet(i)));
}

function training(): Mode {
  const t = new Training(ctx);
  t.onSaber = async () => {
    freeze();
    const color = await ui.ask({
      title: 'Pick your lightsaber',
      choices: COLORS.filter((c) => !c.found).map(({ id, label }) => ({ id, label, color: id })),
    });
    sfx.ignite();
    ctx.save.color = color;
    ctx.save.chapter = 'valley';
    store(ctx.save);
    await ui.fade(true);
    ui.hud(false);
    await ui.ask({ title: 'Years later...', text: 'You trained every day. You grew up. And one evening, the robots came.', choices: [{ id: 'go', label: 'Go!' }] });
    void next();
  };
  return t;
}

/** Leaving in the middle of a level and coming back starts in the same room. */
const savedRoom = (def: GroundDef) => (!replay && ctx.save.at?.level === def.title ? Math.min(ctx.save.at.room, def.rooms.length - 1) : 0);
/** Fighting for fun from the menu: the story doesn't move. */
let replay = false;

function fight(def: GroundDef, done: () => void, intro?: () => void, room = savedRoom(def), tries = 0, quiet = false): Promise<void> {
  return change(
    () => {
      const g = new Ground(ctx, def, { room, extra: Math.min(4, tries) }); // one more heart after each knock-out
      g.onDone = () => {
        if (!replay) ctx.save.at = undefined;
        done();
      };
      g.onRoom = (r) => {
        if (replay) return;
        ctx.save.at = { level: def.title, room: r };
        store(ctx.save);
      };
      if (def.lift) g.onLift = () => void ride(def, done, tries);
      g.onDead = async () => {
        freeze();
        const pick = await ui.ask({
          title: 'Knocked out!',
          text: g.enemies.some((e) => e.boss)
            ? `${g.enemies.find((e) => e.boss)!.boss!.name} won this time. Block at the white flash, then hit while they are dizzy.`
            : 'Hold BLOCK when they attack, and dodge out of the red circles.',
          choices: [{ id: 'again', label: 'Try again' }, { id: 'menu', label: 'Menu', cls: 'alt' }],
        });
        if (pick === 'again') void fight(def, done, undefined, g.room, tries + 1);
        else void title();
      };
      return g;
    },
    () => {
      if (!quiet) {
        (mode as Ground).start();
        sfx.ignite();
      }
      intro?.();
    },
  );
}

/** The elevator between two rooms of a ship. */
function ride(def: GroundDef, done: () => void, tries: number): Promise<void> {
  return change(
    () => {
      const l = new Lift(ctx);
      l.onDone = () => {
        if (!replay) {
          ctx.save.at = { level: def.title, room: def.lift! };
          store(ctx.save);
        }
        void fight(def, done, undefined, def.lift, tries, true);
      };
      l.onDead = async () => {
        freeze();
        const pick = await ui.ask({
          title: 'The elevator crashed!',
          text: 'Press UP again and again, as fast as you can.',
          choices: [{ id: 'again', label: 'Try again' }, { id: 'menu', label: 'Menu', cls: 'alt' }],
        });
        if (pick === 'again') void ride(def, done, tries);
        else void title();
      };
      return l;
    },
    () => (mode as Lift).start(),
  );
}

/** Speeder bikes, on the way to the next ship. */
function chase(n: number, done: () => void): Promise<void> {
  return change(() => {
    const c = new Chase(ctx, n);
    c.onDone = done;
    c.onDead = async () => {
      freeze();
      const pick = await ui.ask({
        title: 'You crashed!',
        text: 'Steer around the trees, jump over the logs, and hold SHOOT behind a rider.',
        choices: [{ id: 'again', label: 'Try again' }, { id: 'menu', label: 'Menu', cls: 'alt' }],
      });
      if (pick === 'again') void chase(n, done);
      else void title();
    };
    return c;
  });
}

function fly(trip: Trip, arrive: (i: number) => void): Promise<void> {
  return change(() => {
    const m = new Space(ctx, trip);
    m.onArrive = arrive;
    m.onDead = async () => {
      freeze();
      const pick = await ui.ask({
        title: 'Your ship blew up!',
        text: 'Keep turning so they miss, and hold SHOOT.',
        choices: [{ id: 'again', label: 'Try again' }, { id: 'menu', label: 'Menu', cls: 'alt' }],
      });
      if (pick === 'again') void fly(trip, arrive);
      else void title();
    };
    return m;
  });
}

function afterValley() {
  ctx.save.chapter = 'space';
  store(ctx.save);
  void next();
}

async function afterRaid() {
  const s = ctx.save;
  freeze();
  const have = (u: UpgradeId) => s.upgrades.includes(u);
  const ids = (['heart', 'saber', 'guard', 'ship'] as UpgradeId[]).sort((a, b) => Number(have(a)) - Number(have(b))).slice(0, 3);
  const pick = await ui.ask({
    title: `You beat ${RAIDS[s.raids].boss!.name}!`,
    text: `The ${RAIDERS[s.raids].name} is yours. Take one thing from the treasure chest.`,
    choices: ids.map((id) => ({ id, label: UPGRADES[id].name, text: UPGRADES[id].text, icon: ICON[UPGRADES[id].icon] })),
  });
  s.upgrades.push(pick as UpgradeId);
  s.raids++;
  if (s.raids >= RAIDERS.length) s.chapter = 'giant';
  store(s);
  void next();
}

async function afterChambu() {
  const s = ctx.save;
  freeze();
  sfx.fanfare();
  s.chapter = 'planets';
  s.planets = 0;
  store(s);
  gameFinished('win');
  await ui.ask({
    title: `You beat ${BOSS_NAME}!`,
    text: 'You win two prizes.',
    choices: [
      { id: 'a', label: `${BOSS_NAME}'s gun`, text: 'Press GUN to shoot robots from far away.', icon: ICON.gun },
      { id: 'b', label: 'Metal Cutter', text: 'Your lightsaber now cuts through the thickest metal and walls.', icon: ICON.hit },
    ],
  });
  const how = await ui.ask({
    title: 'What happens to the giant ship?',
    choices: [{ id: 'one', label: 'Destroy', cls: 'red' }, { id: 'all', label: 'Destruction', cls: 'red' }],
  });
  await change(() => {
    const m = new Space(ctx, { kind: 'boom', big: how === 'all' });
    m.onArrive = async () => {
      freeze();
      await ui.ask({ title: '10 planets, 10 bosses', text: 'Every boss is harder than the last one. And every boss makes your lightsaber better.', choices: [{ id: 'go', label: 'Fly!' }] });
      void next();
    };
    return m;
  });
  ui.hud(false);
}

async function afterPlanet(i: number) {
  const s = ctx.save;
  freeze();
  const p = PLANETS[i];
  if (i < s.planets) {
    await ui.ask({ title: `You beat ${p.boss.name} again!`, choices: [{ id: 'go', label: 'Fly on' }] });
    return void next();
  }
  s.planets = i + 1;
  if (s.planets === 10) s.color = 'rainbow';
  store(s);
  sfx.fanfare();
  gameFinished('win', s.planets);
  await ui.ask({
    title: `You beat ${p.boss.name}!`,
    text: `${s.planets} of 10 bosses. Your prize for your lightsaber:`,
    choices: [{ id: 'go', label: p.prize.name, text: p.prize.text, icon: ICON.hit }],
  });
  if (s.planets === 10) {
    await ui.ask({ title: 'All 10 bosses are beaten!', text: `But a dark ship is coming out of the stars. ${BOSS_NAME} is back, and he brought his three captains.`, choices: [{ id: 'go', label: 'Fight!', cls: 'red' }] });
  }
  void next();
}

async function afterFinale() {
  const s = ctx.save;
  freeze();
  sfx.fanfare();
  s.finale = true;
  store(s);
  gameFinished('win', 11);
  await change(() => {
    const m = new Space(ctx, { kind: 'boom', big: true });
    m.onArrive = async () => {
      freeze();
      sfx.theme();
      await ui.ask({ title: 'You saved the galaxy!', text: `You started as a young boy with a wooden stick. Now ${BOSS_NAME} is gone for good. You win a golden cape and three more hearts.`, choices: [{ id: 'go', label: 'Keep flying' }] });
      void next();
    };
    return m;
  });
  ui.hud(false);
}

// ---------- menus ----------

async function title() {
  party?.leave();
  party = undefined;
  replay = false;
  freeze();
  ui.hud(false);
  use(new Space(ctx, { kind: 'title' }));
  ui.hud(false);
  const s = ctx.save;
  const started = s.chapter !== 'train';
  const pick = await ui.ask({
    title: 'Destroy <em>or</em> Destruction',
    html: true,
    cls: 'title',
    keys: true,
    choices: started
      ? [{ id: 'go', label: 'Keep playing' }, ...(beaten() ? [{ id: 'raid', label: 'Raid a ship', cls: 'alt' }] : []), ...(s.chapter === 'valley' ? [] : [{ id: 'arena', label: 'Arena', cls: 'alt' }]), ...(beaten() ? [{ id: 'chase', label: 'Speeder chase', cls: 'alt' }] : []), { id: 'battle', label: 'Battle', cls: 'alt' }, { id: 'blade', label: 'Lightsaber', cls: 'alt' }, { id: 'new', label: 'New game', cls: 'alt' }]
      : [{ id: 'go', label: 'Play' }, { id: 'battle', label: 'Battle', cls: 'alt' }],
  });
  if (pick === 'new') {
    const sure = await ui.ask({ title: 'Start over?', text: 'Your lightsaber and prizes will be gone.', choices: [{ id: 'no', label: 'No, keep them' }, { id: 'yes', label: 'Yes, start over', cls: 'red' }] });
    if (sure === 'no') return void title();
    ctx.save = fresh();
    store(ctx.save);
  }
  if (pick === 'blade') return void bladeMenu();
  if (pick === 'battle') return void battleMenu();
  gameStarted();
  if (pick === 'chase') {
    replay = true;
    return void chase(rides++, async () => {
      freeze();
      await ui.ask({ title: 'You caught them all!', choices: [{ id: 'go', label: 'Back to the menu' }] });
      void title();
    });
  }
  if (pick === 'arena') return void playArena();
  if (pick === 'raid') return void raidMenu();
  if (ctx.save.chapter === 'train') await ui.crawl(CRAWL);
  void next();
}

// ---------- battles, with friends or bots ----------

let party: Match | undefined;

async function battleMenu() {
  const pick = await ui.ask({
    title: 'Battle',
    text: 'Jedi against bad guys. Bots fill the empty places.',
    choices: [
      { id: 'bots', label: 'With bots', text: 'Start right away.', icon: ICON.hit },
      { id: 'make', label: 'Make a room', text: 'Your friends join with a room number.', icon: ICON.force },
      { id: 'join', label: 'Join a room', text: 'Type the number your friend sees.', icon: ICON.ship },
      { id: 'back', label: 'Back', cls: 'alt' },
    ],
  });
  if (pick === 'back') return void title();
  if (pick === 'bots') return enter(new Match(ctx));
  let code = '';
  if (pick === 'join') {
    const typed = await ui.askCode(4);
    if (!typed) return void battleMenu();
    code = typed;
  }
  ui.wait(pick === 'join' ? 'Joining...' : 'Making a room...');
  try {
    const net = await import('./net');
    enter(new Match(ctx, await (code ? net.join(code) : net.host())));
  } catch (err) {
    console.warn(err);
    const gone = (err as Error).name === 'NoRoom';
    await ui.ask({
      title: gone ? `There is no room ${code}` : 'That did not work',
      text: gone ? 'Check the number with your friend and try again.' : code ? 'The two devices could not find each other. Try with both on the same Wi-Fi.' : 'Check your internet and try again.',
      choices: [{ id: 'ok', label: 'Back' }],
    });
    void battleMenu();
  }
}

function enter(m: Match) {
  party = m;
  let head = 'Who do you want to be?';
  const icons: Partial<Record<Role, string>> = { jedi: ICON.hit, golden: ICON.gun, shield: ICON.block };
  m.onLobby = () => {
    if (m.busy || party !== m) return;
    ui.lobby({
      title: head,
      code: m.net?.code,
      note: m.host ? '' : m.going ? 'Your friends are in a battle.' : 'Waiting for your friend to press Start.',
      players: m.players.map((p) => ({ name: p.name, what: ROLES[p.role].name, you: p.uid === m.uid, bad: teamOf(p.role) === 'bad' })),
      roles: (['jedi', 'golden', 'shield'] as const).map((id) => ({ id, name: ROLES[id].name, text: ROLES[id].text, icon: icons[id]!, on: m.me?.role === id })),
      start: m.host || m.going ? { label: m.host ? 'Start' : 'Jump in', act: () => m.start() } : undefined,
      pick: (id) => m.pick(id as Role),
      leave: () => void title(),
    });
  };
  m.onStart = () => {
    ui.closePanel();
    gameStarted();
    void change(() => {
      const b = m.create();
      b.onOver = (won, winner, score) => {
        if (party !== m) return;
        freeze();
        ui.hud(false);
        gameFinished(won ? 'win' : 'loss', score[winner]);
        head = `${winner === 'jedi' ? 'The Jedi won' : 'The bad guys won'} ${score[winner]} to ${score[winner === 'jedi' ? 'bad' : 'jedi']}!`;
        m.finish();
      };
      return b;
    }, () => m.battle?.start());
  };
  m.onLost = () => {
    freeze();
    party = undefined;
    void ui.ask({ title: 'The room is gone', text: 'Your friend left, or the connection stopped.', choices: [{ id: 'ok', label: 'Back to the menu' }] }).then(() => title());
  };
  m.onLobby();
}

/** Which chase the menu plays next. */
let rides = 0;

/** Every color found so far, and where the others are hidden. */
async function bladeMenu() {
  const s = ctx.save;
  const has = (c: (typeof COLORS)[number]) => !c.found || s.crystals.includes(c.id) || (c.id === 'rainbow' && s.planets > 9);
  const missing = COLORS.find((c) => !has(c));
  s.color = await ui.ask({
    title: 'Your lightsaber',
    text: missing ? `You have ${COLORS.filter(has).length} of ${COLORS.length} colors. There is a crystal ${missing.found}.` : 'You found every color!',
    choices: COLORS.map((c) => ({ id: c.id, label: c.label, color: c.id, off: !has(c), cls: c.id === s.color ? 'on' : '' })),
  });
  sfx.ignite();
  store(s);
  void title();
}

/** How many captains can be fought again. */
const beaten = () => (ctx.save.chapter === 'giant' || ctx.save.chapter === 'planets' ? RAIDS.length : ctx.save.raids);

/** Waves without end. It's over at the first knock-out. */
async function playArena() {
  replay = true;
  await change(() => {
    const g = new Ground(ctx, arena());
    g.onDead = async () => {
      freeze();
      const best = ctx.save.arena;
      const record = g.waves > best;
      if (record) {
        ctx.save.arena = g.waves;
        store(ctx.save);
      }
      gameFinished('loss', g.waves);
      const pick = await ui.ask({
        title: record ? 'New record!' : 'Knocked out!',
        text: `You beat ${g.waves} ${g.waves === 1 ? 'wave' : 'waves'}. ${record ? '' : `Your record is ${best}.`}`,
        choices: [{ id: 'again', label: 'Play again' }, { id: 'menu', label: 'Menu', cls: 'alt' }],
      });
      if (pick === 'again') void playArena();
      else void title();
    };
    return g;
  }, () => {
    (mode as Ground).start();
    sfx.ignite();
  });
}

async function raidMenu() {
  const pick = await ui.ask({
    title: 'Raid a ship',
    text: 'Each one has its own boss. They get stronger as you do.',
    choices: [
      ...RAIDS.slice(0, beaten()).map((r, i) => ({ id: String(i), label: r.boss!.name, text: `On the ${RAIDERS[i].name}`, icon: ICON.ship })),
      { id: 'back', label: 'Back', cls: 'alt' },
    ],
  });
  if (pick === 'back') return void title();
  replay = true;
  const def = raidAgain(+pick, ctx.save.planets);
  void fight(def, async () => {
    freeze();
    sfx.fanfare();
    await ui.ask({ title: `You beat ${def.boss!.name}!`, choices: [{ id: 'go', label: 'Back to the menu' }] });
    void title();
  });
}

const pauseBtn = document.querySelector<HTMLButtonElement>('#pause')!;
async function pause() {
  if (paused || !input.enabled) return;
  // friends keep playing while this menu is open
  if (party?.net) {
    input.enabled = false;
    input.reset();
  } else freeze();
  pauseBtn.blur();
  const pick = await ui.ask({ title: party?.net ? 'Menu' : 'Paused', keys: true, choices: [{ id: 'go', label: 'Keep playing' }, { id: 'menu', label: party ? 'Leave' : 'Menu', cls: 'alt' }] });
  if (pick === 'menu') void title();
  else {
    input.enabled = true;
    paused = false;
  }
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

let last = 0;
let slow = 0;
function step(dt: number) {
  if (!paused) mode.update(dt);
  input.endFrame();
}
function frame(now: number) {
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000;
  last = now;
  const dt = Math.min(0.05, raw);
  step(dt);
  post.render(mode.scene, mode.camera);
  // on a slow machine, skip the corner shadows, then draw fewer pixels, then skip the glow
  slow = raw > 0.028 && raw < 0.3 ? slow + 1 : Math.max(0, slow - 2);
  if (slow > (post.deep ? 35 : 70) && (ratio > 1 || post.on)) {
    if (post.deep) post.deep = false;
    else if (ratio > 1) ratio = Math.max(1, ratio - 0.35);
    else post.on = false;
    slow = 0;
    size();
  }
}

size();
void title();
if (import.meta.env.DEV && location.search.includes('step')) {
  // play-testing: the test script moves time itself
  Object.assign(window, { game: { ctx, step, input, store, next, get mode() { return mode; }, get party() { return party; }, get paused() { return paused; }, renderer, draw: () => post.render(mode.scene, mode.camera) } });
} else requestAnimationFrame(frame);

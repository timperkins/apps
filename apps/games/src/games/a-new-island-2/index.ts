// A New Island 2 (designed by Tim on a handwritten page): you sail away with the Master Sword, the
// gloom sinks your ship at a new island, Samuel (stuck in the sword for 700 years) tells you about
// Gloomando, you put the Power Stone on the sword, do 5 quests and beat Gloomando in a huge coliseum.
import './style.css';
import type { GameModule } from '../types';
import { Game, type Input, type SaveData, type Voice } from './game';
import { Renderer, type IslandFriend, type IslandSeen } from './render';
import { together } from '../../net/together';
import { weaponName, BAG_SIZE, QUESTS } from './data';
import { isMuted, setMuted, sfx } from './audio';
import { gameFinished, gameStarted } from '../../lab';

const SLOTS = [1, 2, 3];
const slotKey = (n: number) => `anewisland2-slot-${n}`;
interface SlotMeta {
  savedAt: number;
  hearts: number;
  quests: number;
  wins: number;
}
function readSlot(n: number): { meta: SlotMeta; data: SaveData } | null {
  try {
    const raw = localStorage.getItem(slotKey(n));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
function writeSlot(n: number, g: Game) {
  try {
    const data = g.save();
    const meta: SlotMeta = { savedAt: Date.now(), hearts: data.maxHearts, quests: g.questsDone(), wins: data.flags.wins };
    localStorage.setItem(slotKey(n), JSON.stringify({ meta, data }));
    return true;
  } catch {
    return false;
  }
}
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const CONTROLS = `
  <div class="ni-keys for-keys">
    <div><b>WASD / arrows</b> walk</div>
    <div><b>Left click / Space</b> swing your sword</div>
    <div><b>Hold right click</b> draw your bow, let go to shoot</div>
    <div><b>E</b> talk · open · seal · look</div>
    <div><b>V</b> pick up weapons, arrows, apples and more</div>
    <div><b>Hit a tree</b> for an apple (4 hits chops it down) · <b>H</b> eat an apple</div>
    <div><b>Q</b> switch sword · <b>1-9</b> pick a weapon</div>
    <div><b>I</b> bag · <b>M</b> map · <b>Esc</b> menu</div>
  </div>
  <div class="ni-keys for-touch">
    <div><b>Stick</b> walk</div>
    <div><b>⚔️</b> swing your sword</div>
    <div><b>Hold 🏹</b> draw your bow, let go to shoot</div>
    <div><b>E</b> talk · open · light · pull</div>
    <div><b>V</b> pick up weapons, arrows, apples and more</div>
    <div><b>Hit a tree</b> for an apple (4 hits chops it down) · <b>🍎</b> eat an apple</div>
    <div><b>🔄</b> switch sword</div>
    <div><b>🎒</b> bag · <b>🗺️</b> map · <b>⏸</b> menu</div>
  </div>`;

const game: GameModule = {
  mount(root, { onExit }) {
    const el = document.createElement('div');
    el.className = 'ni';
    el.tabIndex = 0;
    el.innerHTML = `<canvas class="ni-canvas"></canvas>
      <div class="ni-touch" hidden>
        <div class="ni-stick"><div class="ni-knob"></div></div>
        <div class="ni-tbtns">
          <button data-t="swing" class="big">⚔️</button>
          <button data-t="bow">🏹</button>
          <button data-t="act">E</button>
          <button data-t="pick">V</button>
          <button data-t="cycle">🔄</button>
          <button data-t="eat">🍎</button>
        </div>
        <div class="ni-ttop"><button data-t="bag">🎒</button><button data-t="map">🗺️</button><button data-t="pause">⏸</button></div>
      </div>
      <div class="ni-ui"></div>`;
    root.appendChild(el);
    const cv = el.querySelector('canvas')!;
    const ui = el.querySelector<HTMLDivElement>('.ni-ui')!;
    const touchEl = el.querySelector<HTMLDivElement>('.ni-touch')!;

    // friends explore the same island, each on their own adventure, and help each other out
    const friends = together<IslandSeen>(el, {
      game: 'a-new-island-2', unit: ' ⭐', onChange: () => { if (screen !== 'title') friends.playing(true); },
      mix: (a, b, f) => ({ ...b, x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }),
    });
    friends.listen('quest', (from) => {
      if (screen === 'title') return;
      g.player.arrows += 5;
      g.player.apples += 2;
      friends.say(`${from.name} finished a quest! You get 5 arrows and 2 apples.`);
    });
    let quests = 0, wasPlaying = false, helpT = 0, restT = 0;
    /** Tells friends where you are. Their swings hurt your knights, and standing together heals you. */
    function withFriends(dt: number) {
      const p = g.player, on = screen !== 'title';
      if (on !== wasPlaying) { wasPlaying = on; quests = g.questsDone(); friends.playing(on); }
      rd.friends = on ? friends.others().filter((o): o is IslandFriend => !!o.view) : [];
      if (!on) return;
      const q = g.questsDone();
      if (q === quests + 1) friends.send('quest');
      quests = q;
      friends.score(q);
      friends.share({ x: p.x, y: p.y, face: p.face, mov: p.moving, sw: p.swingT > 0 });
      if (screen !== 'play' || g.cut) return;
      helpT -= dt; restT += dt;
      if (helpT <= 0) for (const f of rd.friends) {
        if (!f.view.sw) continue;
        const k = g.knights.find((n) => Math.hypot(n.x - f.view.x, n.y - f.view.y) < 52);
        if (k) { g.hitKnight(k, 2, f.view.x, f.view.y); helpT = 0.35; }
      }
      const near = rd.friends.some((f) => Math.hypot(f.view.x - p.x, f.view.y - p.y) < 60);
      if (!near) restT = 0;
      else if (restT > 5) { restT = 0; if (p.hp > 0) p.hp = Math.min(p.maxHearts * 4, p.hp + 1); }
    }

    let g = new Game();
    let rd = new Renderer(cv, g);
    type Screen = 'title' | 'play' | 'menu' | 'slots' | 'bag' | 'dialog' | 'win';
    let screen: Screen = 'title';
    let slotMode: 'save' | 'load' = 'load';
    let slotBack: Screen = 'title';
    let note = '';

    // ---------- input ----------
    const keys = new Set<string>();
    let swingPressed = false;
    let interactPressed = false;
    let cyclePressed = false;
    let eatPressed = false;
    let pickPressed = false;
    let mouseRight = false;
    let mouseSwing = false;
    let mouseX = 0, mouseY = 0;
    let touchMode = window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window;
    let stickX = 0, stickY = 0;
    let stickId: number | null = null;
    let touchBow = false;

    const dpr = () => Math.min(2, window.devicePixelRatio || 1);
    const resize = () => rd.resize(el.clientWidth, el.clientHeight, dpr());
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(el);

    function render() {
      ui.innerHTML = '';
      const html = (s: string) => {
        ui.innerHTML = s;
      };
      if (screen === 'title') {
        const any = SLOTS.some((n) => readSlot(n));
        html(`<div class="ni-title">
          <h1>A New Island 2</h1>
          <p class="ni-tag">The gloom sank your ship at a new island. Listen to Samuel, the knight stuck in your Master Sword, help the islanders with 5 quests and beat Gloomando in the giant coliseum.</p>
          <div class="ni-menu">
            <button class="ni-btn big" data-a="new">New game</button>
            <button class="ni-btn" data-a="load" ${any ? '' : 'disabled'}>Load</button>
            <button class="ni-btn ghost" data-a="exit">Back to games</button>
          </div>
          ${CONTROLS}
          <p class="ni-note"><span class="for-keys">Plays with a keyboard and mouse, or with the touch buttons on a phone.</span><span class="for-touch">Use the stick and the buttons.</span></p>
        </div>`);
      } else if (screen === 'menu') {
        const can = g.canSave();
        html(`<div class="ni-dim"><div class="ni-panel">
          <h2>Paused</h2>
          ${note ? `<p class="ni-msg">${esc(note)}</p>` : ''}
          <div class="ni-menu">
            <button class="ni-btn big" data-a="resume">Resume</button>
            <button class="ni-btn" data-a="save" ${can ? '' : 'disabled'}>Save</button>
            <button class="ni-btn" data-a="load">Load</button>
            <button class="ni-btn" data-a="savequit" ${can ? '' : 'disabled'}>Save and quit</button>
            <button class="ni-btn" data-a="quit">Quit</button>
            <button class="ni-btn ghost" data-a="mute">${isMuted() ? 'Sound: off' : 'Sound: on'}</button>
          </div>
          ${can ? '' : '<p class="ni-dim-t">You can\'t save during the fight with Gloomando or a cutscene.</p>'}
          ${CONTROLS}
        </div></div>`);
      } else if (screen === 'slots') {
        const rows = SLOTS.map((n) => {
          const s = readSlot(n);
          const desc = s
            ? `${new Date(s.meta.savedAt).toLocaleString()} · ${s.meta.hearts} hearts · ${s.meta.quests}/${QUESTS.length} quests${s.meta.wins ? ' · won!' : ''}`
            : 'Empty';
          const dis = slotMode === 'load' && !s ? 'disabled' : '';
          return `<button class="ni-btn slot" data-slot="${n}" ${dis}><b>Slot ${n}</b><span>${esc(desc)}</span></button>`;
        }).join('');
        html(`<div class="ni-dim"><div class="ni-panel">
          <h2>${slotMode === 'save' ? 'Save game' : 'Load game'}</h2>
          <div class="ni-slots">${rows}</div>
          <div class="ni-row"><button class="ni-btn ghost" data-a="back">Back</button></div>
        </div></div>`);
      } else if (screen === 'bag') {
        const p = g.player;
        const list = p.weapons.map((w, i) => {
          const on = w.id === p.sword || w.id === p.bow;
          const weak = w.master && (w.weakUntil ?? 0) > g.time;
          return `<div class="ni-item ${on ? 'on' : ''}">
            <span class="ni-k">${i + 1}</span>
            <span class="ni-name">${w.kind === 'sword' ? '⚔' : '🏹'} ${esc(weaponName(w))}<small>${weak ? 'resting' : `${g.swordDmg(w)} damage`} · ${w.dur}/${w.maxDur} uses</small></span>
            <button class="ni-btn sm" data-eq="${w.id}" ${on ? 'disabled' : ''}>${on ? 'Using' : 'Use'}</button>
            ${w.master ? '' : `<button class="ni-btn sm ghost" data-drop="${w.id}">Drop</button>`}
          </div>`;
        }).join('');
        html(`<div class="ni-dim"><div class="ni-panel">
          <h2>Bag (${p.weapons.length}/${BAG_SIZE})</h2>
          <p class="ni-dim-t">${p.arrows} arrows · All weapons break after a while. The Master Sword only loses its power for 3 minutes.</p>
          <div class="ni-bag">${list || '<p>No weapons. You are using your fists!</p>'}</div>
          <div class="ni-row"><button class="ni-btn big" data-a="close">Close</button></div>
        </div></div>`);
      } else if (screen === 'dialog' && g.dialog) {
        const d = g.dialog;
        html(`<div class="ni-talk"><div class="ni-talk-box">
          <div class="ni-who">${esc(d.who)}</div>
          <p>${esc(d.text)}</p>
          <div class="ni-row">${d.buttons.map((b, i) => `<button class="ni-btn ${i === 0 ? 'big' : ''}" data-dlg="${i}">${esc(b.label)}</button>`).join('')}</div>
        </div></div>`);
        ui.querySelector<HTMLButtonElement>('[data-dlg="0"]')?.focus();
      } else if (screen === 'win') {
        html(`<div class="ni-dim win"><div class="ni-panel">
          <h2>You win!</h2>
          <p>You beat Gloomando, the Gloom Dragon, and freed the Lost Islands. Samuel is proud of you (and still stuck in your sword).</p>
          <p class="ni-dim-t">${g.totalKills} Dragon Knights defeated · ${g.player.maxHearts} hearts</p>
          <div class="ni-row"><button class="ni-btn big" data-a="afterwin">Keep playing</button></div>
          <p class="ni-dim-t">You will start right outside the coliseum gate.</p>
        </div></div>`);
      }
      if (screen !== 'dialog') el.focus();
    }

    function startNew() {
      g = new Game();
      rd = new Renderer(cv, g);
      resize();
      screen = 'play';
      gameStarted();
      render();
      g.startCut('intro');
    }
    function loadSlot(n: number) {
      const s = readSlot(n);
      if (!s) return;
      g = new Game();
      g.load(s.data);
      rd = new Renderer(cv, g);
      resize();
      screen = 'play';
      gameStarted();
      note = '';
      render();
    }
    function openMenu() {
      note = '';
      keys.clear();
      mouseRight = false;
      touchBow = false;
      screen = 'menu';
      render();
    }

    ui.addEventListener('click', (e) => {
      const t = (e.target as HTMLElement).closest('button');
      if (!t) return;
      const a = t.dataset.a;
      if (t.dataset.slot) {
        const n = Number(t.dataset.slot);
        if (slotMode === 'save') {
          note = writeSlot(n, g) ? `Saved to slot ${n}.` : 'Could not save (storage is full or blocked).';
          screen = 'menu';
          if (slotBack === 'play') {
            onExit();
            return;
          }
        } else loadSlot(n);
        render();
        return;
      }
      if (t.dataset.dlg) {
        const d = g.dialog;
        if (!d) return;
        const b = d.buttons[Number(t.dataset.dlg)];
        g.dialog = null;
        b.act();
        screen = g.dialog ? 'dialog' : 'play';
        render();
        return;
      }
      if (t.dataset.eq) {
        g.equip(Number(t.dataset.eq));
        sfx.pickup();
        render();
        return;
      }
      if (t.dataset.drop) {
        g.dropWeapon(Number(t.dataset.drop));
        render();
        return;
      }
      switch (a) {
        case 'new': startNew(); break;
        case 'load':
          slotMode = 'load';
          slotBack = screen;
          screen = 'slots';
          render();
          break;
        case 'save':
          slotMode = 'save';
          slotBack = 'menu';
          screen = 'slots';
          render();
          break;
        case 'savequit':
          slotMode = 'save';
          slotBack = 'play'; // marker: quit after saving
          screen = 'slots';
          render();
          break;
        case 'quit': onExit(); break;
        case 'exit': onExit(); break;
        case 'resume':
        case 'close':
          screen = 'play';
          render();
          break;
        case 'back':
          screen = slotBack === 'title' ? 'title' : 'menu';
          render();
          break;
        case 'mute':
          setMuted(!isMuted());
          render();
          break;
        case 'afterwin':
          g.afterWin();
          screen = 'play';
          render();
          break;
      }
    });

    const onKey = (e: KeyboardEvent) => {
      if (e.repeat && e.type === 'keydown' && (e.code === 'Escape' || e.code === 'KeyM' || e.code === 'KeyI')) return;
      touchMode = false;
      if (e.type === 'keyup') {
        keys.delete(e.code);
        return;
      }
      if (e.code === 'Escape') {
        e.preventDefault();
        if (screen === 'play') openMenu();
        else if (screen === 'menu' || screen === 'bag') {
          screen = 'play';
          render();
        } else if (screen === 'slots') {
          screen = slotBack === 'title' ? 'title' : 'menu';
          render();
        } else if (screen === 'dialog') {
          // Esc closes a talk with its last button ("Not now" / "OK")
          const d = g.dialog;
          if (d) {
            const b = d.buttons[d.buttons.length - 1];
            g.dialog = null;
            if (d.buttons.length === 1) b.act();
          }
          screen = g.dialog ? 'dialog' : 'play';
          render();
        }
        return;
      }
      if (screen === 'dialog' && (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyE')) {
        e.preventDefault();
        ui.querySelector<HTMLButtonElement>('[data-dlg="0"]')?.click();
        return;
      }
      if (screen === 'bag' && e.code === 'KeyI') {
        screen = 'play';
        render();
        return;
      }
      if (screen !== 'play') return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (g.cut) {
        if (e.code === 'Space' || e.code === 'Enter') skip();
        return;
      }
      keys.add(e.code);
      if (e.code === 'Space') swingPressed = true;
      if (e.code === 'KeyE') interactPressed = true;
      if (e.code === 'KeyQ') cyclePressed = true;
      if (e.code === 'KeyH') eatPressed = true;
      if (e.code === 'KeyV') pickPressed = true;
      if (e.code === 'KeyM') g.showMap = !g.showMap;
      if (e.code === 'KeyI') {
        screen = 'bag';
        render();
      }
      const dig = /^Digit([1-9])$/.exec(e.code);
      if (dig) {
        const w = g.player.weapons[Number(dig[1]) - 1];
        if (w) {
          g.equip(w.id);
          sfx.pickup();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);

    cv.addEventListener('mousemove', (e) => {
      mouseX = e.offsetX;
      mouseY = e.offsetY;
    });
    cv.addEventListener('mousedown', (e) => {
      if (screen !== 'play') return;
      touchMode = false;
      mouseX = e.offsetX;
      mouseY = e.offsetY;
      if (g.cut) {
        skip();
        return;
      }
      if (g.showMap) {
        g.showMap = false;
        return;
      }
      if (e.button === 0) {
        swingPressed = true;
        mouseSwing = true;
      }
      if (e.button === 2) mouseRight = true;
    });
    const onUp = (e: MouseEvent) => {
      if (e.button === 2) mouseRight = false;
    };
    window.addEventListener('mouseup', onUp);
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('contextmenu', (e) => e.preventDefault());

    // ---------- touch ----------
    const stick = touchEl.querySelector<HTMLDivElement>('.ni-stick')!;
    const knob = touchEl.querySelector<HTMLDivElement>('.ni-knob')!;
    const setStick = (cx: number, cy: number) => {
      const r = stick.getBoundingClientRect();
      const ox = cx - (r.left + r.width / 2), oy = cy - (r.top + r.height / 2);
      const max = r.width / 2;
      const l = Math.hypot(ox, oy);
      const k = l > max ? max / l : 1;
      stickX = (ox * k) / max;
      stickY = (oy * k) / max;
      knob.style.transform = `translate(${ox * k}px, ${oy * k}px)`;
    };
    stick.addEventListener('pointerdown', (e) => {
      stickId = e.pointerId;
      stick.setPointerCapture(e.pointerId);
      setStick(e.clientX, e.clientY);
    });
    stick.addEventListener('pointermove', (e) => {
      if (e.pointerId === stickId) setStick(e.clientX, e.clientY);
    });
    const endStick = (e: PointerEvent) => {
      if (e.pointerId !== stickId) return;
      stickId = null;
      stickX = stickY = 0;
      knob.style.transform = '';
    };
    stick.addEventListener('pointerup', endStick);
    stick.addEventListener('pointercancel', endStick);
    touchEl.addEventListener('pointerdown', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (!b) return;
      e.preventDefault();
      touchMode = true;
      const t = b.dataset.t;
      if (t === 'swing') swingPressed = true;
      if (t === 'bow') {
        touchBow = true;
        b.setPointerCapture(e.pointerId);
      }
      if (t === 'act') interactPressed = true;
      if (t === 'cycle') cyclePressed = true;
      if (t === 'eat') eatPressed = true;
      if (t === 'pick') pickPressed = true;
      if (t === 'map') g.showMap = !g.showMap;
      if (t === 'bag') {
        screen = 'bag';
        render();
      }
      if (t === 'pause') openMenu();
    });
    const bowUp = (e: PointerEvent) => {
      const b = (e.target as HTMLElement).closest('button');
      if (b?.dataset.t === 'bow') touchBow = false;
    };
    touchEl.addEventListener('pointerup', bowUp);
    touchEl.addEventListener('pointercancel', bowUp);
    touchEl.addEventListener('contextmenu', (e) => e.preventDefault());
    cv.addEventListener('touchstart', () => {
      touchMode = true;
      if (screen === 'play' && g.cut) skip();
      else if (screen === 'play' && g.showMap) g.showMap = false;
    }, { passive: true });

    const skip = () => {
      g.skipCut();
      try {
        if ('speechSynthesis' in window) speechSynthesis.cancel();
      } catch {
        /* ignore */
      }
    };
    // voices: Gloomando is deep and growly, Samuel whispers, you sound like you
    const speak = (text: string, voice: Voice) => {
      if (isMuted() || !('speechSynthesis' in window)) return;
      try {
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        const vs = speechSynthesis.getVoices();
        const en = vs.filter((v) => /^en/i.test(v.lang));
        const male = en.find((v) => /male|david|daniel|fred|george|james|guy|ralph/i.test(v.name));
        const soft = en.find((v) => /whisper|female|samantha|karen|moira|tessa|zira|aria/i.test(v.name));
        if (voice === 'deep') {
          u.voice = male ?? en[0] ?? null;
          u.pitch = 0.05;
          u.rate = 0.78;
          u.volume = 1;
        } else if (voice === 'whisper') {
          u.voice = soft ?? male ?? en[0] ?? null;
          u.pitch = 0.6;
          u.rate = 0.82;
          u.volume = 0.45;
        } else {
          u.voice = en[0] ?? null;
          u.pitch = 1.1;
          u.rate = 0.95;
          u.volume = 0.9;
        }
        speechSynthesis.speak(u);
      } catch {
        /* no speech on this device */
      }
    };

    // ---------- loop ----------
    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      withFriends(dt);
      if (screen === 'title') {
        // the island drifts by behind the title
        g.cam.x = g.world.crash.px + Math.sin(now / 9000) * 900;
        g.cam.y = g.world.crash.py - 1500 + Math.cos(now / 11000) * 600;
        rd.render(dpr(), touchMode, true);
        return;
      }
      if (screen === 'play' && !g.showMap) {
        let mx = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
        let my = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
        if (stickX || stickY) {
          mx = stickX;
          my = stickY;
        }
        const aiming = mouseSwing || mouseRight;
        const inp: Input = {
          mx, my,
          aimX: aiming ? g.cam.x + (mouseX - rd.w / 2) / rd.z : null,
          aimY: aiming ? g.cam.y + (mouseY - rd.h / 2) / rd.z : null,
          swing: swingPressed, bowHeld: mouseRight || touchBow || keys.has('ShiftLeft') || keys.has('ShiftRight'), interact: interactPressed, cycle: cyclePressed, eat: eatPressed, pickup: pickPressed,
          autoAim: touchMode,
        };
        swingPressed = interactPressed = cyclePressed = eatPressed = pickPressed = mouseSwing = false;
        g.update(dt, inp);
        if (g.dialog) {
          screen = 'dialog';
          keys.clear();
          mouseRight = false;
          touchBow = false;
          render();
        } else if (g.winPending) {
          screen = 'win';
          gameFinished('win');
          render();
        }
      } else if (screen === 'play') {
        swingPressed = interactPressed = cyclePressed = eatPressed = pickPressed = mouseSwing = false;
      }
      while (g.speech.length) {
        const l = g.speech.shift()!;
        speak(l.text, l.voice);
      }
      const showTouch = touchMode && screen === 'play' && !g.cut;
      if (touchEl.hidden === showTouch) touchEl.hidden = !showTouch;
      rd.render(dpr(), touchMode);
    };
    render();
    raf = requestAnimationFrame(frame);

    return () => {
      friends.close();
      cancelAnimationFrame(raf);
      try {
        if ('speechSynthesis' in window) speechSynthesis.cancel();
      } catch {
        /* ignore */
      }
      ro.disconnect();
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
      window.removeEventListener('mouseup', onUp);
      el.remove();
    };
  },
};

export default game;

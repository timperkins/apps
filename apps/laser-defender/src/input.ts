/**
 * Input for up to four local players.
 *
 * Devices: keyboard + mouse (or twin-stick touch on phones), a second keyboard player on the
 * arrow keys, and up to four gamepads. Each joined player gets a Controller that reads only its
 * own device.
 */

export type DeviceId = 'kb1' | 'kb2' | 'pad0' | 'pad1' | 'pad2' | 'pad3';

export interface Controller {
  device: DeviceId;
  /** Screen-space move vector, length 0..1. y is down. */
  move(): { x: number; y: number };
  /** Screen-space aim from a stick, or null when it's idle. */
  stickAim(): { x: number; y: number } | null;
  /** True when this player aims with the mouse. */
  mouseAim(): boolean;
  firing(): boolean;
  takeBolt(): boolean;
  takeDash(): boolean;
  /** How hard to pull the aim onto nearby enemies, in radians. 0 = none. */
  assist(): number;
}

export type MenuAction = 'left' | 'right' | 'ok' | 'back' | 'start' | '1' | '2' | '3';

const DEAD = 0.22;

interface Pad {
  connected: boolean;
  axes: number[];
  down: boolean[];
  edges: Set<number>;
}

const KB1_BOLT = ['KeyQ', 'KeyE', 'Mouse2', 'TouchBolt'];
const KB1_DASH = ['Space', 'ShiftLeft', 'TouchDash'];
const KB2_FIRE = ['Slash', 'Numpad0', 'ControlRight'];
const KB2_BOLT = ['Period', 'NumpadDecimal'];
const KB2_DASH = ['ShiftRight', 'NumpadEnter'];

export class Input {
  keys = new Set<string>();
  /** Keys (and buttons) pressed since a controller last took them. */
  private edges = new Set<string>();
  mouseX = 0;
  mouseY = 0;
  mouseSeen = false;
  mouseFire = false;
  /** Touch move stick, screen space, length 0..1. */
  moveX = 0;
  moveY = 0;
  /** Touch aim vector in screen space, or null when the right stick is idle. */
  touchAim: { x: number; y: number } | null = null;
  touch = false;
  /** True while a second player is on the arrow keys, so player 1 gives them up. */
  kb2Joined = false;
  pads: Pad[] = [0, 1, 2, 3].map(() => ({ connected: false, axes: [0, 0, 0, 0], down: [], edges: new Set<number>() }));
  private menuQueue: { device: DeviceId; action: MenuAction }[] = [];
  private moveId = -1;
  private aimId = -1;
  private moveOrigin = { x: 0, y: 0 };
  private aimOrigin = { x: 0, y: 0 };

  constructor(
    private surface: HTMLElement,
    private stickL: HTMLElement,
    private stickR: HTMLElement,
    boltBtn: HTMLElement,
    dashBtn: HTMLElement,
    private onKey: (code: string) => void,
  ) {
    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
      this.edges.add(e.code);
      if (e.code === 'Space' || e.code.startsWith('Arrow') || e.code === 'Slash') e.preventDefault();
      this.keyMenu(e.code);
      this.onKey(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => {
      this.keys.clear();
      this.mouseFire = false;
    });
    surface.addEventListener('mousemove', (e) => {
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
      this.mouseSeen = true;
    });
    surface.addEventListener('mousedown', (e) => {
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
      this.mouseSeen = true;
      if (e.button === 0) this.mouseFire = true;
      if (e.button === 2) this.edges.add('Mouse2');
    });
    addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouseFire = false;
    });
    surface.addEventListener('contextmenu', (e) => e.preventDefault());

    surface.addEventListener('touchstart', (e) => this.touchStart(e), { passive: false });
    surface.addEventListener('touchmove', (e) => this.touchMove(e), { passive: false });
    surface.addEventListener('touchend', (e) => this.touchEnd(e), { passive: false });
    surface.addEventListener('touchcancel', (e) => this.touchEnd(e), { passive: false });

    const press = (el: HTMLElement, code: string) => {
      el.addEventListener('touchstart', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.touch = true;
        this.edges.add(code);
        el.classList.add('down');
      }, { passive: false });
      el.addEventListener('touchend', () => el.classList.remove('down'));
      el.addEventListener('mousedown', (e) => {
        e.stopPropagation();
        this.edges.add(code);
      });
    };
    press(boltBtn, 'TouchBolt');
    press(dashBtn, 'TouchDash');
  }

  // ---------------- keyboard menus ----------------

  private keyMenu(code: string) {
    const kb1: Record<string, MenuAction> = { KeyA: 'left', KeyD: 'right', Space: 'ok', Digit1: '1', Digit2: '2', Digit3: '3' };
    const kb2: Record<string, MenuAction> = { ArrowLeft: 'left', ArrowRight: 'right', Enter: 'ok', NumpadEnter: 'ok', Backspace: 'back', Numpad1: '1', Numpad2: '2', Numpad3: '3' };
    if (kb1[code]) this.menuQueue.push({ device: 'kb1', action: kb1[code] });
    if (kb2[code]) this.menuQueue.push({ device: 'kb2', action: kb2[code] });
  }

  /** Menu presses since the last call, from every device. */
  takeMenu() {
    const q = this.menuQueue;
    this.menuQueue = [];
    return q;
  }

  // ---------------- gamepads ----------------

  /** Read the gamepads. Call once per frame. */
  poll() {
    const list = navigator.getGamepads ? navigator.getGamepads() : [];
    for (let i = 0; i < 4; i++) {
      const gp = list[i];
      const pad = this.pads[i];
      pad.edges.clear();
      if (!gp || !gp.connected) {
        pad.connected = false;
        pad.down = [];
        continue;
      }
      pad.connected = true;
      pad.axes = [gp.axes[0] ?? 0, gp.axes[1] ?? 0, gp.axes[2] ?? 0, gp.axes[3] ?? 0];
      const down = gp.buttons.map((b) => b.pressed || b.value > 0.4);
      down.forEach((d, b) => {
        if (d && !pad.down[b]) pad.edges.add(b);
      });
      // Treat a flick of the left stick as a d-pad press for menus.
      const lx = pad.axes[0];
      const wasL = pad.down[100], wasR = pad.down[101];
      down[100] = lx < -0.6;
      down[101] = lx > 0.6;
      if (down[100] && !wasL) pad.edges.add(100);
      if (down[101] && !wasR) pad.edges.add(101);
      pad.down = down;

      const device = `pad${i}` as DeviceId;
      const push = (action: MenuAction) => this.menuQueue.push({ device, action });
      if (pad.edges.has(14) || pad.edges.has(100)) push('left');
      if (pad.edges.has(15) || pad.edges.has(101)) push('right');
      if (pad.edges.has(0)) push('ok');
      if (pad.edges.has(1)) push('back');
      if (pad.edges.has(9)) push('start');
    }
  }

  padCount() {
    return this.pads.filter((p) => p.connected).length;
  }

  // ---------------- touch ----------------

  private touchStart(e: TouchEvent) {
    e.preventDefault();
    this.touch = true;
    document.body.classList.add('touch');
    for (const t of Array.from(e.changedTouches)) {
      if (t.clientX < innerWidth / 2 && this.moveId < 0) {
        this.moveId = t.identifier;
        this.moveOrigin = { x: t.clientX, y: t.clientY };
        this.place(this.stickL, t.clientX, t.clientY, 0, 0);
      } else if (t.clientX >= innerWidth / 2 && this.aimId < 0) {
        this.aimId = t.identifier;
        this.aimOrigin = { x: t.clientX, y: t.clientY };
        this.place(this.stickR, t.clientX, t.clientY, 0, 0);
      }
    }
  }

  private touchMove(e: TouchEvent) {
    e.preventDefault();
    const R = 55;
    for (const t of Array.from(e.changedTouches)) {
      if (t.identifier === this.moveId) {
        let dx = t.clientX - this.moveOrigin.x, dy = t.clientY - this.moveOrigin.y;
        const d = Math.hypot(dx, dy);
        if (d > R) {
          // Drag the stick base along so it never feels stuck.
          this.moveOrigin.x += (dx / d) * (d - R);
          this.moveOrigin.y += (dy / d) * (d - R);
          dx = t.clientX - this.moveOrigin.x;
          dy = t.clientY - this.moveOrigin.y;
        }
        this.moveX = dx / R;
        this.moveY = dy / R;
        const l = Math.hypot(this.moveX, this.moveY);
        if (l < 0.15) this.moveX = this.moveY = 0;
        this.place(this.stickL, this.moveOrigin.x, this.moveOrigin.y, dx, dy);
      } else if (t.identifier === this.aimId) {
        let dx = t.clientX - this.aimOrigin.x, dy = t.clientY - this.aimOrigin.y;
        const d = Math.hypot(dx, dy);
        if (d > R) {
          this.aimOrigin.x += (dx / d) * (d - R);
          this.aimOrigin.y += (dy / d) * (d - R);
          dx = t.clientX - this.aimOrigin.x;
          dy = t.clientY - this.aimOrigin.y;
        }
        this.touchAim = d > 12 ? { x: dx, y: dy } : null;
        this.place(this.stickR, this.aimOrigin.x, this.aimOrigin.y, dx, dy);
      }
    }
  }

  private touchEnd(e: TouchEvent) {
    for (const t of Array.from(e.changedTouches)) {
      if (t.identifier === this.moveId) {
        this.moveId = -1;
        this.moveX = this.moveY = 0;
        this.stickL.classList.remove('on');
      } else if (t.identifier === this.aimId) {
        this.aimId = -1;
        this.touchAim = null;
        this.stickR.classList.remove('on');
      }
    }
  }

  private place(el: HTMLElement, x: number, y: number, dx: number, dy: number) {
    el.classList.add('on');
    el.style.transform = `translate(${x}px, ${y}px)`;
    (el.firstElementChild as HTMLElement).style.transform = `translate(${dx}px, ${dy}px)`;
  }

  // ---------------- controllers ----------------

  private take(codes: string[]) {
    let hit = false;
    for (const c of codes) if (this.edges.delete(c)) hit = true;
    return hit;
  }

  private anyKey(codes: string[]) {
    return codes.some((c) => this.keys.has(c));
  }

  controller(device: DeviceId): Controller {
    if (device === 'kb1') return this.kb1();
    if (device === 'kb2') return this.kb2();
    return this.pad(Number(device.slice(3)));
  }

  private kb1(): Controller {
    return {
      device: 'kb1',
      move: () => {
        let x = this.moveX, y = this.moveY;
        const k = this.keys, arrows = !this.kb2Joined;
        if (k.has('KeyA') || (arrows && k.has('ArrowLeft'))) x -= 1;
        if (k.has('KeyD') || (arrows && k.has('ArrowRight'))) x += 1;
        if (k.has('KeyW') || (arrows && k.has('ArrowUp'))) y -= 1;
        if (k.has('KeyS') || (arrows && k.has('ArrowDown'))) y += 1;
        return norm(x, y);
      },
      stickAim: () => this.touchAim,
      mouseAim: () => this.mouseSeen && !this.touch,
      firing: () => this.mouseFire || this.keys.has('KeyJ') || this.touchAim !== null,
      takeBolt: () => this.take(this.kb2Joined ? KB1_BOLT : [...KB1_BOLT, ...KB2_BOLT]),
      takeDash: () => this.take(this.kb2Joined ? KB1_DASH : [...KB1_DASH, 'ShiftRight']),
      assist: () => (this.touchAim ? 0.22 : this.mouseSeen && !this.touch ? 0 : 0.45),
    };
  }

  private kb2(): Controller {
    return {
      device: 'kb2',
      move: () => {
        const k = this.keys;
        let x = 0, y = 0;
        if (k.has('ArrowLeft')) x -= 1;
        if (k.has('ArrowRight')) x += 1;
        if (k.has('ArrowUp')) y -= 1;
        if (k.has('ArrowDown')) y += 1;
        return norm(x, y);
      },
      stickAim: () => null,
      mouseAim: () => false,
      firing: () => this.anyKey(KB2_FIRE),
      takeBolt: () => this.take(KB2_BOLT),
      takeDash: () => this.take(KB2_DASH),
      assist: () => 0.45,
    };
  }

  private pad(i: number): Controller {
    const p = this.pads[i];
    const stick = (ax: number, ay: number, dead: number) => {
      const x = p.axes[ax], y = p.axes[ay];
      const l = Math.hypot(x, y);
      if (l < dead) return null;
      const k = Math.min(1, (l - dead) / (1 - dead)) / l;
      return { x: x * k, y: y * k };
    };
    return {
      device: `pad${i}` as DeviceId,
      move: () => {
        const s = stick(0, 1, DEAD) ?? { x: 0, y: 0 };
        let { x, y } = s;
        if (p.down[14]) x -= 1;
        if (p.down[15]) x += 1;
        if (p.down[12]) y -= 1;
        if (p.down[13]) y += 1;
        return norm(x, y);
      },
      stickAim: () => stick(2, 3, 0.35),
      mouseAim: () => false,
      // Right stick aims and fires (like the phone), or hold the right trigger.
      firing: () => stick(2, 3, 0.35) !== null || !!p.down[7],
      takeBolt: () => p.edges.delete(6) || p.edges.delete(5) || p.edges.delete(2),
      takeDash: () => p.edges.delete(0) || p.edges.delete(4),
      assist: () => 0.3,
    };
  }

  reset() {
    this.edges.clear();
    this.mouseFire = false;
    this.menuQueue = [];
  }
}

function norm(x: number, y: number) {
  const l = Math.hypot(x, y);
  if (l > 1) { x /= l; y /= l; }
  return { x, y };
}

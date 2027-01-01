// Joystick, round buttons, keyboard and mouse, all read the same way.
//   a: hit / shoot   b: block / boost   c: dodge   d: gun   j: jump   f: force   u: up, for the elevator

export const BTNS = ['a', 'b', 'c', 'd', 'j', 'f', 'u'] as const;
export type Btn = (typeof BTNS)[number];
const none = (): Record<Btn, boolean> => ({ a: false, b: false, c: false, d: false, j: false, f: false, u: false });

const KEYS: Record<string, Btn> = {
  Space: 'a', KeyJ: 'a', Enter: 'a',
  ShiftLeft: 'b', ShiftRight: 'b', KeyK: 'b',
  KeyL: 'c', KeyE: 'c', KeyX: 'c',
  KeyF: 'd', KeyI: 'd',
  KeyQ: 'j', KeyC: 'j', KeyU: 'j',
  KeyR: 'f', KeyO: 'f',
};
const DIRS: Record<string, [number, number]> = {
  KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};

export class Input {
  private keys = new Set<string>();
  private touch = none();
  private mouse = none();
  private queue = new Set<Btn>();
  private stickId: number | null = null;
  private sx = 0;
  private sy = 0;
  /** Off while a menu is open. */
  enabled = false;

  constructor(view: HTMLElement) {
    const stick = document.querySelector<HTMLElement>('#stick')!;
    const knob = stick.querySelector<HTMLElement>('i')!;
    let ox = 0;
    let oy = 0;
    const R = 46;
    const release = () => {
      this.stickId = null;
      this.sx = this.sy = 0;
      knob.style.transform = stick.style.transform = '';
    };
    view.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return;
      if (e.pointerType === 'mouse') {
        const b: Btn = e.button === 2 ? 'b' : 'a';
        this.mouse[b] = true;
        this.queue.add(b);
        return;
      }
      if (this.stickId !== null || e.clientX > innerWidth * 0.55) return;
      this.stickId = e.pointerId;
      view.setPointerCapture(e.pointerId);
      ox = e.clientX;
      oy = e.clientY;
      // the stick jumps to the thumb
      stick.style.transform = '';
      const r = stick.getBoundingClientRect();
      stick.style.transform = `translate(${ox - r.x - r.width / 2}px, ${oy - r.y - r.height / 2}px)`;
    });
    view.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.stickId) return;
      const dx = e.clientX - ox;
      const dy = e.clientY - oy;
      const d = Math.hypot(dx, dy);
      const k = d > R ? R / d : 1;
      this.sx = (dx * k) / R;
      this.sy = (-dy * k) / R;
      knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
    });
    for (const ev of ['pointerup', 'pointercancel'] as const) {
      window.addEventListener(ev, (e) => {
        if (e.pointerId === this.stickId) release();
        if (e.pointerType === 'mouse') this.mouse.a = this.mouse.b = false;
      });
    }
    window.addEventListener('contextmenu', (e) => e.preventDefault());

    for (const b of BTNS) {
      const el = document.querySelector<HTMLElement>(`#btn-${b}`)!;
      const up = () => {
        this.touch[b] = false;
        el.classList.remove('on');
      };
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (!this.enabled) return;
        el.setPointerCapture(e.pointerId);
        this.touch[b] = true;
        this.queue.add(b);
        el.classList.add('on');
      });
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('lostpointercapture', up);
    }

    window.addEventListener('keydown', (e) => {
      if (!this.enabled || e.metaKey || e.ctrlKey || e.altKey) return;
      if (KEYS[e.code] || DIRS[e.code]) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      if (KEYS[e.code]) this.queue.add(KEYS[e.code]);
      if (e.code === 'ArrowUp' || e.code === 'KeyW') this.queue.add('u');
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => {
      this.reset();
      release();
    });
  }

  reset() {
    this.keys.clear();
    this.queue.clear();
    for (const b of BTNS) this.touch[b] = this.mouse[b] = false;
  }

  /** Direction, at most 1 long. x: right, y: up the screen. */
  axis(): { x: number; y: number } {
    let x = this.sx;
    let y = this.sy;
    for (const k of this.keys) {
      const d = DIRS[k];
      if (d) {
        x += d[0];
        y += d[1];
      }
    }
    const l = Math.hypot(x, y);
    if (l < 0.12) return { x: 0, y: 0 };
    return l > 1 ? { x: x / l, y: y / l } : { x, y };
  }

  held(b: Btn): boolean {
    if (this.touch[b] || this.mouse[b]) return true;
    for (const k of this.keys) if (KEYS[k] === b) return true;
    return false;
  }

  /** True once per press. */
  pressed(b: Btn): boolean {
    return this.queue.delete(b);
  }

  /** Forget presses nobody used this frame. */
  endFrame() {
    this.queue.clear();
  }
}

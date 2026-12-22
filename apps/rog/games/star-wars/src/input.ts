// Keyboard and touch controls, turned into one Input.
import type { Input } from './sim';

const keys = new Set<string>();
const held = { attack: false, jump: false, power: false };
let stick = { x: 0, y: 0 };
let touch = window.matchMedia('(pointer: coarse)').matches;

const GAME_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'];

export function isTouch(): boolean {
  return touch;
}

export function readInput(flying: boolean): Input {
  const on = (...codes: string[]): boolean => codes.some((k) => keys.has(k));
  const kx = (on('ArrowRight', 'KeyD') ? 1 : 0) - (on('ArrowLeft', 'KeyA') ? 1 : 0);
  const ky = (on('ArrowDown', 'KeyS') ? 1 : 0) - (on('ArrowUp', 'KeyW') ? 1 : 0);
  return {
    mx: kx || stick.x,
    my: ky || stick.y,
    attack: on('Space') || held.attack,
    jump: !flying && (on('ArrowUp', 'KeyW') || held.jump),
    power: on('KeyE', 'Enter', 'ShiftLeft', 'ShiftRight') || held.power,
  };
}

export function clearInput(): void {
  keys.clear();
  held.attack = held.jump = held.power = false;
  stick = { x: 0, y: 0 };
}

/** `playing` says whether keys belong to the battle or to the menus. */
export function initInput(playing: () => boolean): void {
  window.addEventListener('keydown', (e) => {
    if (!playing()) return;
    keys.add(e.code);
    if (GAME_KEYS.includes(e.code) || e.code === 'Enter') e.preventDefault();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', clearInput);
  window.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch' || touch) return;
    touch = true;
    document.body.classList.add('touch');
  });
  document.body.classList.toggle('touch', touch);

  for (const name of ['attack', 'jump', 'power'] as const) {
    const el = document.querySelector<HTMLElement>(`#b-${name}`)!;
    const set = (on: boolean) => (e: Event) => {
      e.preventDefault();
      held[name] = on;
      el.classList.toggle('down', on);
    };
    el.addEventListener('pointerdown', set(true));
    for (const up of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(up, set(false));
  }

  // The stick appears wherever the left thumb lands.
  const zone = document.querySelector<HTMLElement>('#stick-zone')!;
  const base = document.querySelector<HTMLElement>('#stick')!;
  const knob = document.querySelector<HTMLElement>('#knob')!;
  let id = -1;
  let cx = 0;
  let cy = 0;
  zone.addEventListener('pointerdown', (e) => {
    if (id !== -1) return;
    id = e.pointerId;
    zone.setPointerCapture(id);
    cx = e.clientX;
    cy = e.clientY;
    const r = zone.getBoundingClientRect();
    base.style.left = `${cx - r.left}px`;
    base.style.top = `${cy - r.top}px`;
    base.style.bottom = 'auto';
    base.classList.add('on');
  });
  zone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return;
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    const d = Math.hypot(dx, dy) || 1;
    const k = Math.min(1, d / 48);
    knob.style.transform = `translate(${(dx / d) * k * 48}px, ${(dy / d) * k * 48}px)`;
    stick = d < 9 ? { x: 0, y: 0 } : { x: (dx / d) * k, y: (dy / d) * k };
  });
  const end = (e: PointerEvent): void => {
    if (e.pointerId !== id) return;
    id = -1;
    stick = { x: 0, y: 0 };
    knob.style.transform = '';
    base.classList.remove('on');
  };
  zone.addEventListener('pointerup', end);
  zone.addEventListener('pointercancel', end);
}

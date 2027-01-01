import type { Sfx } from './audio';

const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;

export const ICON = {
  fire: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="6"/><path d="M12 2v6M12 16v6M2 12h6M16 12h6"/></svg>',
  fly: '<svg viewBox="0 0 24 24"><path d="M12 3v9M7 8l5-5 5 5M8 15c0 3 1 4 1 6M16 15c0 3-1 4-1 6M12 15v6"/></svg>',
  roll: '<svg viewBox="0 0 24 24"><path d="M4 18c1-9 9-12 15-7M20 5v7h-7"/></svg>',
  rocket: '<svg viewBox="0 0 24 24"><path d="M12 2c3 4 3 8 3 12H9c0-4 0-8 3-12zM9 11l-4 6h4M15 11l4 6h-4M12 18v4"/></svg>',
  heart: '<svg viewBox="0 0 24 24"><path d="M12 20S3 14.500 3 8.500A4.700 4.700 0 0 1 12 6.500 4.700 4.700 0 0 1 21 8.500C21 14.500 12 20 12 20z"/></svg>',
  sound: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9zM17 9a4 4 0 0 1 0 6"/></svg>',
  mute: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9zM17 9l5 6M22 9l-5 6"/></svg>',
  lock: '<svg viewBox="0 0 24 24"><path d="M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3"/></svg>',
  star: '<svg viewBox="0 0 24 24"><path d="M12 3l2.700 6 6.300.600-4.800 4.200 1.500 6.200L12 16.700 6.300 20l1.500-6.200L3 9.600 9.300 9z"/></svg>',
};

export interface Choice {
  id: string;
  label: string;
  cls?: string;
}

const mouse = matchMedia('(hover: hover) and (pointer: fine)').matches;

/** Makes an element with text in it. */
export function el(tag: string, cls = '', text = ''): HTMLElement {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

export class Ui {
  private sayTimer = 0;
  private hearts = '';
  constructor(private sfx: Sfx) {}

  hud(on: boolean) {
    $('#hud').hidden = $('#pad').hidden = $('#tally').hidden = !on;
    if (!on) {
      $('#objective').hidden = $('#meter').hidden = $('#arrow').hidden = $('#mark').hidden = true;
      $('#banner').className = '';
    }
  }
  buttons(rockets: boolean) {
    const set = (id: string, icon: string, label: string, key: string) => {
      $(id).innerHTML = `${icon}<span>${mouse ? key : label}</span><i></i>`;
      $(id).setAttribute('aria-label', label);
    };
    set('#btn-a', ICON.fire, 'SHOOT', 'SPACE');
    set('#btn-b', ICON.fly, 'FLY', 'SHIFT');
    set('#btn-c', ICON.roll, 'ROLL', 'E');
    set('#btn-d', ICON.rocket, 'ROCKETS', 'F');
    $('#btn-d').hidden = !rockets;
  }
  /** Darkens a button until it is ready again: 0 just used, 1 ready. */
  ready(b: 'b' | 'c' | 'd', v: number) {
    const i = $(`#btn-${b} i`);
    if (i) i.style.transform = `scaleY(${1 - Math.max(0, Math.min(1, v))})`;
  }
  glow(b: 'a' | 'b' | 'c' | 'd' | null) {
    for (const k of ['a', 'b', 'c', 'd']) $(`#btn-${k}`).classList.toggle('glow', k === b);
  }
  health(hp: number, max: number) {
    const key = `${hp}/${max}`;
    if (key === this.hearts) return;
    this.hearts = key;
    $('#hearts').innerHTML = Array.from({ length: max }, (_, i) => ICON.heart.replace('<svg', `<svg class="${i < hp ? '' : 'off'}"`)).join('');
  }
  fuel(v: number, empty: boolean) {
    $('#fuel i').style.transform = `scaleX(${Math.max(0, Math.min(1, v))})`;
    $('#fuel').classList.toggle('empty', empty);
  }
  /** Money, and how many bad guys until the next special gem. */
  tally(coins: number, toGem: number, gems: number) {
    $('#coins').textContent = coins.toLocaleString('en-US');
    const pips = $('#pips');
    if (pips.childElementCount !== 10) pips.replaceChildren(...Array.from({ length: 10 }, () => el('i')));
    Array.from(pips.children).forEach((p, i) => p.classList.toggle('on', i < 10 - toGem));
    $('#gems').textContent = gems ? `x${gems}` : '';
  }
  objective(text: string) {
    const e = $('#objective');
    e.hidden = !text;
    if (e.textContent !== text) e.textContent = text;
  }
  meter(name: string | null, v = 0, name2 = '', v2 = -1) {
    const e = $('#meter');
    e.hidden = name === null;
    if (name === null) return;
    const rows = e.querySelectorAll<HTMLElement>('.row');
    ([[name, v], [name2, v2]] as const).forEach(([n, x], i) => {
      rows[i].hidden = x < 0 || !n;
      if (rows[i].firstElementChild!.textContent !== n) rows[i].firstElementChild!.textContent = n;
      rows[i].querySelector('i')!.style.transform = `scaleX(${Math.max(0, Math.min(1, x))})`;
    });
  }
  banner(text: string, sub = '', cls = '') {
    const e = $('#banner');
    e.textContent = text;
    if (sub) e.append(el('small', '', sub));
    e.className = '';
    void e.offsetWidth;
    e.className = `show ${cls}`;
  }
  say(who: string, text: string, secs = 5) {
    const e = $('#say');
    e.hidden = false;
    e.firstElementChild!.textContent = who;
    e.lastElementChild!.textContent = text;
    this.sfx.speak(text, who === 'Big Glub');
    clearTimeout(this.sayTimer);
    this.sayTimer = window.setTimeout(() => (e.hidden = true), secs * 1000);
  }
  hush() {
    clearTimeout(this.sayTimer);
    $('#say').hidden = true;
    window.speechSynthesis?.cancel();
  }
  float(x: number, y: number, text: string, cls = '') {
    const box = $('#floaters');
    if (box.childElementCount > 14) box.firstElementChild!.remove();
    const e = el('div', `float ${cls}`, text);
    e.style.cssText = `left:${x}px;top:${y}px`;
    e.addEventListener('animationend', () => e.remove());
    box.append(e);
  }
  arrow(pos: { x: number; y: number; angle: number } | null, label = '') {
    const e = $('#arrow');
    e.hidden = !pos;
    if (!pos) return;
    e.style.transform = `translate(${pos.x}px, ${pos.y}px)`;
    (e.firstElementChild as SVGElement).style.transform = `rotate(${pos.angle}rad)`;
    const s = e.lastElementChild!;
    if (s.textContent !== label) s.textContent = label;
  }
  /** Brackets around the bad guy your gun is locked on to. */
  mark(p: { x: number; y: number; size: number } | null) {
    const e = $('#mark');
    e.hidden = !p;
    if (p) e.style.cssText = `transform:translate(${p.x}px, ${p.y}px);width:${p.size}px;height:${p.size}px;margin:${-p.size / 2}px`;
  }
  async fade(on: boolean) {
    $('#fade').className = on ? 'on' : 'off';
    await new Promise((r) => setTimeout(r, 470));
    if (!on) $('#fade').className = '';
  }
  /** Black bars and a name, for a boss's entrance. */
  cinema(on: boolean, name = '', taunt = '') {
    const e = $('#cinema');
    e.classList.toggle('on', on);
    e.querySelector('b')!.textContent = name;
    if (taunt) e.querySelector('b')!.append(el('small', '', `"${taunt}"`));
  }

  /** Fills the menu layer and gives back the box to put things in. */
  panel(cls: string): HTMLElement {
    const p = $('#panel');
    p.className = cls;
    p.hidden = false;
    const box = el('div', 'in');
    p.replaceChildren(box);
    p.scrollTop = 0;
    return box;
  }
  close() {
    $('#panel').hidden = true;
    $('#panel').replaceChildren();
  }
  button(label: string, cls: string, go: () => void): HTMLButtonElement {
    const b = el('button', `btn ${cls}`, label) as HTMLButtonElement;
    b.addEventListener('click', () => {
      this.sfx.unlock();
      this.sfx.pickup();
      go();
    });
    return b;
  }
  /** Shows a menu and waits for a pick. */
  ask(o: { title: string; text?: string; cls?: string; keys?: boolean; body?: HTMLElement; choices: Choice[] }): Promise<string> {
    const box = this.panel(o.cls ?? 'ask');
    box.append(el(o.cls === 'title' ? 'h1' : 'h2', '', o.title));
    if (o.text) box.append(el('p', '', o.text));
    if (o.body) box.append(o.body);
    const row = el('div', 'row');
    box.append(row);
    if (o.keys && mouse) box.append(el('p', 'keys', 'WASD or arrows: walk. Space or click: shoot. Hold Shift: fly. E: roll. F: rockets. Right mouse button: look around.'));
    return new Promise((done) => {
      for (const c of o.choices) row.append(this.button(c.label, c.cls ?? '', () => {
        this.close();
        done(c.id);
      }));
      row.querySelector('button')?.focus({ preventScroll: true });
    });
  }
}

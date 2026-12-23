import type { Sfx } from './audio';
import { BTNS, type Btn } from './input';

const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;

export const ICON = {
  hit: '<svg viewBox="0 0 24 24"><path d="M9 15 20 4M4 20l3-3M6 13l5 5"/></svg>',
  block: '<svg viewBox="0 0 24 24"><path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z"/></svg>',
  dodge: '<svg viewBox="0 0 24 24"><path d="M4 18c1-9 9-12 15-7M20 5v7h-7"/></svg>',
  fire: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="6"/><path d="M12 2v6M12 16v6M2 12h6M16 12h6"/></svg>',
  boost: '<svg viewBox="0 0 24 24"><path d="M5 13l7-7 7 7M5 20l7-7 7 7"/></svg>',
  heart: '<svg viewBox="0 0 24 24"><path d="M12 20S3 14.500 3 8.500A4.700 4.700 0 0 1 12 6.500 4.700 4.700 0 0 1 21 8.500C21 14.500 12 20 12 20z"/></svg>',
  ship: '<svg viewBox="0 0 24 24"><path d="M12 2c3 4 3 8 3 12H9c0-4 0-8 3-12zM9 11l-5 6h5M15 11l5 6h-5M11 18v3M13 18v3"/></svg>',
  gun: '<svg viewBox="0 0 24 24"><path d="M3 8h17v4h-8l-1 3H8l-1 5H4l1-8H3z"/></svg>',
  jump: '<svg viewBox="0 0 24 24"><path d="M12 17V4M6 10l6-6 6 6M5 21h14"/></svg>',
  up: '<svg viewBox="0 0 24 24"><path d="M12 20V4M4 12l8-8 8 8"/></svg>',
  force: '<svg viewBox="0 0 24 24"><path d="M4 9v6M8 6v12M13 4a11 11 0 0 1 0 16M17 2a15 15 0 0 1 0 20"/></svg>',
  crystal: '<svg viewBox="0 0 24 24"><path d="M12 2l6 7-6 13L6 9zM6 9h12M12 2v20"/></svg>',
  bike: '<svg viewBox="0 0 24 24"><path d="M2 13h9l3-4h4l4 4-4 3H5zM14 9l-2-4H9M8 20h8"/></svg>',
  bolt: '<svg viewBox="0 0 24 24"><path d="M13 2L5 14h6l-1 8 8-12h-6z"/></svg>',
  spin: '<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-3-6M17 2v4h-4"/></svg>',
  sound: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9zM17 9a4 4 0 0 1 0 6"/></svg>',
  mute: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9zM17 9l5 6M22 9l-5 6"/></svg>',
};

export interface Choice {
  id: string;
  label: string;
  text?: string;
  icon?: string;
  cls?: string;
  /** Shows a blade in this color instead of a button. */
  color?: string;
  /** Not found yet. */
  off?: boolean;
}

const mouse = matchMedia('(hover: hover) and (pointer: fine)').matches;

export class Ui {
  private sayTimer = 0;
  private hearts = '';
  constructor(private sfx: Sfx) {}

  hud(on: boolean) {
    $('#hud').hidden = $('#pad').hidden = !on;
    if (!on) {
      $('#objective').hidden = $('#meter').hidden = $('#say').hidden = $('#arrow').hidden = true;
      $('#banner').className = '';
    }
  }

  /** more: jumping and the Force, once the player has a lightsaber. */
  buttons(kind: 'ground' | 'space' | 'lift' | 'bike', gun = false, more = false) {
    const set = (id: string, icon: string, label: string, key: string) => {
      $(id).innerHTML = `${icon}<span>${mouse ? key : label}</span>`;
      $(id).setAttribute('aria-label', label);
    };
    if (kind === 'ground' || kind === 'lift') {
      set('#btn-a', ICON.hit, 'HIT', 'SPACE');
      set('#btn-b', ICON.block, 'BLOCK', 'SHIFT');
      set('#btn-c', ICON.dodge, 'DODGE', 'E');
      set('#btn-d', ICON.gun, 'GUN', 'F');
      set('#btn-f', ICON.force, 'FORCE', 'R');
      set('#btn-u', ICON.up, 'UP!', 'UP!');
    } else {
      set('#btn-a', ICON.fire, 'SHOOT', 'SPACE');
      set('#btn-b', ICON.boost, 'BOOST', 'SHIFT');
    }
    set('#btn-j', ICON.jump, 'JUMP', 'Q');
    $('#btn-d').hidden = !gun;
    $('#btn-b').hidden = kind === 'lift';
    $('#btn-c').hidden = kind !== 'ground';
    $('#btn-j').hidden = !(more || kind === 'lift' || kind === 'bike');
    $('#btn-f').hidden = !(more && kind === 'ground');
    $('#btn-u').hidden = true;
    $('#guard').hidden = kind !== 'ground';
    this.glow(null);
  }

  /** The buttons for whoever you are in a battle. */
  battle(role: 'jedi' | 'golden' | 'shield' | 'general') {
    this.buttons('ground', false, true);
    const put = (id: string, icon: string, label: string, key: string) => {
      $(id).innerHTML = `${icon}<span>${mouse ? key : label}</span>`;
      $(id).setAttribute('aria-label', label);
    };
    if (role === 'jedi') return;
    put('#btn-a', ICON.fire, 'SHOOT', 'SPACE');
    if (role === 'golden') put('#btn-b', ICON.bolt, 'SHOCK', 'SHIFT');
    else put('#btn-b', ICON.spin, 'ROLL', 'SHIFT');
    $('#btn-c').hidden = role === 'shield';
    $('#btn-f').hidden = true;
    $('#guard').hidden = role === 'golden';
  }
  /** Only the big UP button, or everything but it. */
  upButton(on: boolean) {
    $('#btn-u').hidden = !on;
    $('#btn-a').hidden = $('#btn-j').hidden = on;
  }
  /** How full the Force is, 0 to 1. */
  force(v: number) {
    $('#btn-f').style.setProperty('--full', String(v));
  }

  /** Flash one button to show which to press. */
  glow(b: Btn | null) {
    for (const k of BTNS) $(`#btn-${k}`).classList.toggle('glow', k === b);
  }

  health(hp: number, max: number) {
    const key = `${hp}/${max}`;
    if (key === this.hearts) return;
    this.hearts = key;
    $('#hearts').innerHTML = Array.from({ length: max }, (_, i) =>
      ICON.heart.replace('<svg', `<svg class="${i < hp ? '' : 'off'}"`),
    ).join('');
  }
  guard(v: number, broken: boolean) {
    $('#guard i').style.transform = `scaleX(${Math.max(0, v)})`;
    $('#guard').classList.toggle('broken', broken);
  }
  objective(text: string) {
    const el = $('#objective');
    el.hidden = !text;
    el.textContent = text;
  }
  meter(name: string | null, v = 0, boss = false) {
    const el = $('#meter');
    el.hidden = name === null;
    if (name === null) return;
    el.classList.toggle('boss', boss);
    if (el.firstElementChild!.textContent !== name) el.firstElementChild!.textContent = name;
    $('#meter i').style.transform = `scaleX(${Math.max(0, Math.min(1, v))})`;
  }
  banner(text: string, sub = '') {
    const el = $('#banner');
    el.textContent = text;
    if (sub) {
      const s = document.createElement('small');
      s.textContent = sub;
      el.append(s);
    }
    el.className = '';
    void el.offsetWidth;
    el.className = 'show';
  }
  say(who: string, text: string, secs = 5) {
    const el = $('#say');
    el.hidden = false;
    el.firstElementChild!.textContent = who;
    el.lastElementChild!.textContent = text;
    this.sfx.speak(text);
    clearTimeout(this.sayTimer);
    this.sayTimer = window.setTimeout(() => (el.hidden = true), secs * 1000);
  }
  float(x: number, y: number, text: string, color = '#fff') {
    const box = $('#floaters');
    if (box.childElementCount > 14) box.firstElementChild!.remove();
    const el = document.createElement('div');
    el.className = 'float';
    el.textContent = text;
    el.style.cssText = `left:${x}px;top:${y}px;color:${color}`;
    el.addEventListener('animationend', () => el.remove());
    box.append(el);
  }
  arrow(pos: { x: number; y: number; angle: number } | null, label = '') {
    const el = $('#arrow');
    el.hidden = !pos;
    if (!pos) return;
    el.style.transform = `translate(${pos.x}px, ${pos.y}px)`;
    (el.firstElementChild as SVGElement).style.transform = `rotate(${pos.angle}rad)`;
    const s = el.lastElementChild!;
    if (s.textContent !== label) s.textContent = label;
  }

  /** One scene wipes across to the next. */
  async fade(on: boolean) {
    $('#fade').className = on ? 'on' : 'off';
    await new Promise((r) => setTimeout(r, 470));
    if (!on) $('#fade').className = '';
  }

  /** Black bars and a name, for a boss's entrance. */
  cinema(on: boolean, name = '') {
    const el = $('#cinema');
    el.classList.toggle('on', on);
    if (on) el.querySelector('b')!.textContent = name;
  }

  /** The story, floating off into space. Resolves when it ends or is skipped. */
  crawl(o: { before: string; title: string; chapter: string; lines: string[] }): Promise<void> {
    const panel = $('#panel');
    panel.className = 'crawl';
    panel.hidden = false;
    panel.innerHTML = '<p class="before"></p><h1></h1><div class="tilt"><div class="text"><h2></h2></div></div><button class="btn alt">Skip</button>';
    panel.querySelector('.before')!.textContent = o.before;
    panel.querySelector('h1')!.innerHTML = o.title;
    panel.querySelector('h2')!.textContent = o.chapter;
    const box = panel.querySelector('.text')!;
    for (const l of o.lines) {
      const p = document.createElement('p');
      p.textContent = l;
      box.append(p);
    }
    const tune = window.setTimeout(() => this.sfx.theme(), 4000);
    const talk = window.setTimeout(() => this.sfx.speak(o.lines.join(' ')), 10500);
    return new Promise((done) => {
      const end = () => {
        clearTimeout(tune);
        clearTimeout(talk);
        clearTimeout(auto);
        window.speechSynthesis?.cancel();
        panel.hidden = true;
        panel.innerHTML = '';
        done();
      };
      const auto = window.setTimeout(end, 40000);
      const b = panel.querySelector('button')!;
      b.addEventListener('click', end);
      b.focus({ preventScroll: true });
    });
  }

  closePanel() {
    $('#panel').hidden = true;
  }

  /** Who's in the room and who they'll be. Call it again to show what changed. */
  lobby(o: {
    title: string;
    code?: string;
    note?: string;
    players: { name: string; what: string; you: boolean; bad: boolean }[];
    roles: { id: string; name: string; text: string; icon: string; on: boolean }[];
    start?: { label: string; act: () => void };
    pick: (id: string) => void;
    leave: () => void;
  }) {
    const panel = $('#panel');
    const focus = panel.classList.contains('lobby') && !panel.hidden ? (document.activeElement as HTMLElement | null)?.dataset.id : 'start';
    panel.className = 'lobby';
    panel.hidden = false;
    panel.innerHTML = `<div class="in"><h2></h2>${o.code ? '<p class="code"><span>Room number</span><b></b></p>' : ''}<div class="row roles"></div><ul></ul><p class="note"></p><div class="row"></div></div>`;
    panel.querySelector('h2')!.textContent = o.title;
    if (o.code) panel.querySelector('.code b')!.textContent = o.code;
    const button = (cls: string, id: string, act: () => void) => {
      const b = document.createElement('button');
      b.className = cls;
      b.dataset.id = id;
      b.addEventListener('click', () => {
        this.sfx.unlock();
        this.sfx.pickup();
        act();
      });
      return b;
    };
    const roles = panel.querySelector('.roles')!;
    for (const r of o.roles) {
      const b = button(`card ${r.on ? 'on' : ''}`, r.id, () => o.pick(r.id));
      b.setAttribute('aria-pressed', String(r.on));
      b.innerHTML = `${r.icon}<b></b><span></span>`;
      b.querySelector('b')!.textContent = r.name;
      b.querySelector('span')!.textContent = r.text;
      roles.append(b);
    }
    const list = panel.querySelector('ul')!;
    list.hidden = !o.code;
    for (const p of o.players) {
      const li = document.createElement('li');
      li.className = p.bad ? 'bad' : '';
      li.textContent = `${p.you ? 'You' : p.name}: ${p.what}`;
      list.append(li);
    }
    const note = panel.querySelector<HTMLElement>('.note')!;
    note.hidden = !o.note;
    note.textContent = o.note ?? '';
    const row = panel.querySelector('.in')!.lastElementChild!;
    if (o.start) {
      const b = button('btn', 'start', o.start.act);
      b.textContent = o.start.label;
      row.append(b);
    }
    const out = button('btn alt', 'leave', o.leave);
    out.textContent = 'Leave';
    row.append(out);
    panel.querySelector<HTMLElement>(`[data-id="${focus ?? 'start'}"]`)?.focus({ preventScroll: true });
  }

  /** Asks for a room number. Null when they change their mind. */
  askCode(digits: number, wrong = ''): Promise<string | null> {
    const panel = $('#panel');
    panel.className = '';
    panel.hidden = false;
    panel.innerHTML = '<form class="in"><h2>Join a room</h2><p></p><input aria-label="Room number" inputmode="numeric" autocomplete="off" /><div class="row"><button class="btn">Join</button><button type="button" class="btn alt">Back</button></div></form>';
    panel.querySelector('p')!.textContent = wrong || 'Type the room number your friend sees.';
    const field = panel.querySelector('input')!;
    field.maxLength = digits;
    field.placeholder = '0'.repeat(digits);
    field.addEventListener('input', () => (field.value = field.value.replace(/\D/g, '')));
    // typing isn't playing
    for (const ev of ['keydown', 'keyup']) field.addEventListener(ev, (e) => e.stopPropagation());
    field.focus();
    return new Promise((done) => {
      const end = (v: string | null) => {
        this.sfx.unlock();
        this.sfx.pickup();
        panel.hidden = true;
        done(v);
      };
      panel.querySelector('form')!.addEventListener('submit', (e) => {
        e.preventDefault();
        if (field.value.length === digits) end(field.value);
        else field.focus();
      });
      panel.querySelector('.alt')!.addEventListener('click', () => end(null));
    });
  }

  /** Something is loading, with nothing to press. */
  wait(text: string) {
    const panel = $('#panel');
    panel.className = '';
    panel.hidden = false;
    panel.innerHTML = '<div class="in" role="status"><h2></h2></div>';
    panel.querySelector('h2')!.textContent = text;
  }

  /** Shows a menu and waits for a pick. */
  ask(o: { title: string; html?: boolean; text?: string; keys?: boolean; cls?: string; choices: Choice[] }): Promise<string> {
    const panel = $('#panel');
    panel.className = o.cls ?? '';
    panel.hidden = false;
    panel.innerHTML = '<div class="in"></div>';
    const box = panel.firstElementChild!;
    const h = document.createElement(o.html ? 'h1' : 'h2');
    if (o.html) h.innerHTML = o.title;
    else h.textContent = o.title;
    box.append(h);
    if (o.text) {
      const p = document.createElement('p');
      p.textContent = o.text;
      box.append(p);
    }
    const row = document.createElement('div');
    row.className = 'row';
    box.append(row);
    if (o.keys && mouse) {
      const p = document.createElement('p');
      p.className = 'keys';
      p.textContent = 'WASD or arrows: move. Space or click: hit. Shift or right click: block. E: dodge. Q: jump. R: the Force. F: gun, once you win it.';
      box.append(p);
    }
    return new Promise((done) => {
      for (const c of o.choices) {
        const b = document.createElement('button');
        if (c.color) {
          b.className = `swatch ${c.cls ?? ''} ${c.off ? 'off' : ''} ${c.color === 'rainbow' ? 'rainbow' : ''}`;
          b.disabled = !!c.off;
          b.style.setProperty('--c', c.color === 'rainbow' ? '#ffffff80' : c.color);
          b.setAttribute('aria-label', c.label);
          b.innerHTML = '<i></i>';
        } else if (c.text) {
          b.className = 'card';
          b.innerHTML = `${c.icon ?? ''}<b></b><span></span>`;
          b.querySelector('b')!.textContent = c.label;
          b.querySelector('span')!.textContent = c.text;
        } else {
          b.className = `btn ${c.cls ?? ''}`;
          b.textContent = c.label;
        }
        b.addEventListener('click', () => {
          this.sfx.unlock();
          this.sfx.pickup();
          panel.hidden = true;
          done(c.id);
        });
        row.append(b);
      }
      row.querySelector('button')?.focus({ preventScroll: true });
    });
  }
}

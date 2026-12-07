// Deep Sneak's task mini games. Each one fills the task panel and calls done() when finished.
import type { TaskDef } from './map';

type Done = () => void;
type Stop = () => void;

const shuffle = <T,>(a: T[]) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/** Shows the task in `box`. Returns a cleanup function. */
export function runTask(box: HTMLElement, def: TaskDef, done: Done, sound: (f: number) => void): Stop {
  box.innerHTML = '';
  switch (def.kind) {
    case 'wires': return wires(box, done, sound);
    case 'hold': return hold(box, def, done, sound);
    case 'tap': return tap(box, def, done, sound);
    case 'order': return order(box, def, done, sound);
    case 'code': return code(box, done, sound);
    case 'timing': return timing(box, def, done, sound);
  }
}

function wires(box: HTMLElement, done: Done, sound: (f: number) => void): Stop {
  const colors = ['#e53935', '#3d8bfd', '#ffe14d', '#3ecf5a'];
  const left = shuffle([...colors]), right = shuffle([...colors]);
  box.innerHTML = `<p class="ds-thelp">Tap a wire on the left, then the same color on the right.</p>
    <div class="ds-wires"><svg class="ds-wsvg"></svg>
      <div class="ds-wcol">${left.map((c) => `<button data-l="${c}" style="--c:${c}"></button>`).join('')}</div>
      <div class="ds-wcol r">${right.map((c) => `<button data-r="${c}" style="--c:${c}"></button>`).join('')}</div>
    </div>`;
  const svg = box.querySelector('svg')!;
  let pick: HTMLElement | null = null;
  const joined = new Set<string>();
  const onClick = (e: Event) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('button');
    if (!b) return;
    if (b.dataset.l && !joined.has(b.dataset.l)) {
      box.querySelectorAll('[data-l]').forEach((x) => x.classList.remove('on'));
      pick = b; b.classList.add('on'); sound(500);
    } else if (b.dataset.r && pick) {
      if (b.dataset.r === pick.dataset.l) {
        const c = b.dataset.r;
        joined.add(c);
        const R = box.querySelector('.ds-wires')!.getBoundingClientRect(), a = pick.getBoundingClientRect(), z = b.getBoundingClientRect();
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', String(a.right - R.left)); line.setAttribute('y1', String(a.top + a.height / 2 - R.top));
        line.setAttribute('x2', String(z.left - R.left)); line.setAttribute('y2', String(z.top + z.height / 2 - R.top));
        line.setAttribute('stroke', c); line.setAttribute('stroke-width', '10'); line.setAttribute('stroke-linecap', 'round');
        svg.appendChild(line);
        pick.classList.remove('on'); pick.classList.add('ok'); b.classList.add('ok');
        pick = null;
        sound(760);
        if (joined.size === colors.length) setTimeout(done, 350);
      } else { b.classList.add('bad'); setTimeout(() => b.classList.remove('bad'), 300); sound(160); }
    }
  };
  box.addEventListener('click', onClick);
  return () => box.removeEventListener('click', onClick);
}

function hold(box: HTMLElement, def: TaskDef, done: Done, sound: (f: number) => void): Stop {
  const verb = def.id === 7 ? 'pump' : 'oil';
  box.innerHTML = `<p class="ds-thelp">Hold the button down until the meter is full.</p>
    <div class="ds-meter"><i></i></div>
    <button class="ds-hold">${def.icon} Hold to ${verb}</button>`;
  const bar = box.querySelector<HTMLElement>('.ds-meter i')!, btn = box.querySelector<HTMLButtonElement>('.ds-hold')!;
  let v = 0, down = false, last = performance.now(), raf = 0, beep = 0, finished = false;
  const loop = () => {
    raf = requestAnimationFrame(loop);
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    v = Math.max(0, Math.min(1, v + (down ? dt / 2.6 : -dt / 6)));
    bar.style.width = `${v * 100}%`;
    if (down && now - beep > 220) { beep = now; sound(300 + v * 500); }
    if (v >= 1 && !finished) { finished = true; cancelAnimationFrame(raf); setTimeout(done, 250); }
  };
  raf = requestAnimationFrame(loop);
  const on = (e: Event) => { e.preventDefault(); down = true; btn.classList.add('on'); };
  const off = () => { down = false; btn.classList.remove('on'); };
  btn.addEventListener('pointerdown', on);
  window.addEventListener('pointerup', off);
  const key = (e: KeyboardEvent) => { if (e.key === ' ' || e.key === 'Enter') { if (e.type === 'keydown') down = true; else down = false; e.preventDefault(); } };
  window.addEventListener('keydown', key); window.addEventListener('keyup', key);
  return () => { cancelAnimationFrame(raf); window.removeEventListener('pointerup', off); window.removeEventListener('keydown', key); window.removeEventListener('keyup', key); };
}

function tap(box: HTMLElement, def: TaskDef, done: Done, sound: (f: number) => void): Stop {
  const setup: Record<number, { help: string; thing: string; after: string; bg: string }> = {
    3: { help: 'Tap every piece of kelp to chop it.', thing: '🥬', after: '🥗', bg: '#a97448' },
    8: { help: 'Tap each hungry fish to feed it.', thing: '🐟', after: '😋', bg: '#1f6f8b' },
    9: { help: 'Tap each messy bunk to make it.', thing: '🛏️', after: '✨', bg: '#5e566e' },
    11: { help: 'Tap the barnacles to scrub them off.', thing: '🦪', after: '💧', bg: '#3a7aa5' },
  };
  const s = setup[def.id] ?? setup[3];
  const n = 7;
  box.innerHTML = `<p class="ds-thelp">${s.help}</p><div class="ds-tapzone" style="background:${s.bg}"></div>`;
  const zone = box.querySelector<HTMLElement>('.ds-tapzone')!;
  let left = n;
  for (let i = 0; i < n; i++) {
    const b = document.createElement('button');
    b.className = 'ds-tapthing';
    b.textContent = s.thing;
    b.style.left = `${8 + Math.random() * 78}%`;
    b.style.top = `${8 + Math.random() * 74}%`;
    b.style.animationDelay = `${Math.random()}s`;
    b.onclick = () => {
      if (b.disabled) return;
      b.disabled = true; b.textContent = s.after; b.classList.add('got');
      sound(500 + (n - left) * 70);
      if (--left === 0) setTimeout(done, 350);
    };
    zone.appendChild(b);
  }
  return () => {};
}

function order(box: HTMLElement, def: TaskDef, done: Done, sound: (f: number) => void): Stop {
  const n = 6;
  const thing = def.id === 10 ? '⭐' : '🐚';
  box.innerHTML = `<p class="ds-thelp">${def.id === 10 ? 'Tap the stars from 1 to 6 to chart the course.' : 'Tap the shells in order, 1 to 6.'}</p><div class="ds-tapzone" style="background:${def.id === 10 ? '#13203a' : '#55606a'}"><svg class="ds-wsvg"></svg></div>`;
  const zone = box.querySelector<HTMLElement>('.ds-tapzone')!, svg = zone.querySelector('svg')!;
  let next = 1;
  const spots: { x: number; y: number }[] = [];
  for (let i = 1; i <= n; i++) {
    let x = 0, y = 0;
    for (let k = 0; k < 40; k++) { x = 10 + Math.random() * 78; y = 10 + Math.random() * 72; if (spots.every((p) => Math.hypot(p.x - x, p.y - y) > 18)) break; }
    spots.push({ x, y });
    const b = document.createElement('button');
    b.className = 'ds-tapthing ds-num';
    b.innerHTML = `${thing}<b>${i}</b>`;
    b.style.left = `${x}%`; b.style.top = `${y}%`;
    b.onclick = () => {
      if (b.disabled) return;
      if (i !== next) {
        sound(160);
        zone.classList.add('bad'); setTimeout(() => zone.classList.remove('bad'), 300);
        next = 1; svg.innerHTML = '';
        zone.querySelectorAll<HTMLButtonElement>('.ds-num').forEach((x) => { x.disabled = false; x.classList.remove('got'); });
        return;
      }
      b.disabled = true; b.classList.add('got');
      if (i > 1) {
        const a = spots[i - 2], z = spots[i - 1];
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', `${a.x + 4}%`); line.setAttribute('y1', `${a.y + 5}%`); line.setAttribute('x2', `${z.x + 4}%`); line.setAttribute('y2', `${z.y + 5}%`);
        line.setAttribute('stroke', '#ffe14d'); line.setAttribute('stroke-width', '4'); line.setAttribute('stroke-dasharray', '8 6');
        svg.appendChild(line);
      }
      sound(440 + i * 80);
      if (++next > n) setTimeout(done, 350);
    };
    zone.appendChild(b);
  }
  return () => {};
}

function code(box: HTMLElement, done: Done, sound: (f: number) => void): Stop {
  const secret = String(Math.floor(1000 + Math.random() * 9000));
  box.innerHTML = `<p class="ds-thelp">Type the code from the sticky note.</p>
    <div class="ds-codebox"><div class="ds-note">${secret}</div><div class="ds-lcd"></div></div>
    <div class="ds-keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '⌫', 0, '✓'].map((k) => `<button data-k="${k}">${k}</button>`).join('')}</div>`;
  const screen = box.querySelector<HTMLElement>('.ds-lcd')!;
  let typed = '';
  const press = (k: string) => {
    if (k === '⌫') typed = typed.slice(0, -1);
    else if (k === '✓') {
      if (typed === secret) { screen.classList.add('ok'); sound(880); setTimeout(done, 300); return; }
      screen.classList.add('bad'); sound(160); setTimeout(() => screen.classList.remove('bad'), 350); typed = '';
    } else if (typed.length < 4) { typed += k; sound(600); if (typed === secret) { screen.textContent = typed; screen.classList.add('ok'); sound(880); setTimeout(done, 300); return; } }
    screen.textContent = typed.padEnd(4, '·');
  };
  screen.textContent = '····';
  const onClick = (e: Event) => { const k = (e.target as HTMLElement).closest<HTMLElement>('[data-k]')?.dataset.k; if (k) press(k); };
  const onKey = (e: KeyboardEvent) => { if (/^[0-9]$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('⌫'); else if (e.key === 'Enter') press('✓'); };
  box.addEventListener('click', onClick);
  window.addEventListener('keydown', onKey);
  return () => { box.removeEventListener('click', onClick); window.removeEventListener('keydown', onKey); };
}

function timing(box: HTMLElement, def: TaskDef, done: Done, sound: (f: number) => void): Stop {
  const need = 3;
  box.innerHTML = `<p class="ds-thelp">${def.id === 5 ? 'Stop the sweep when it is on the green blip.' : 'Stop the needle in the green zone.'} <b class="ds-hits">0 / ${need}</b></p>
    <div class="ds-bar"><span class="ds-zone"></span><i class="ds-needle"></i></div>
    <button class="ds-hold">${def.icon} Stop!</button>`;
  const zone = box.querySelector<HTMLElement>('.ds-zone')!, needle = box.querySelector<HTMLElement>('.ds-needle')!, hits = box.querySelector<HTMLElement>('.ds-hits')!;
  let pos = 0, dir = 1, speed = 0.55, z0 = 0, got = 0, raf = 0, last = performance.now(), frozen = 0;
  const place = () => { z0 = 0.1 + Math.random() * 0.68; zone.style.left = `${z0 * 100}%`; };
  place();
  const loop = () => {
    raf = requestAnimationFrame(loop);
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (now < frozen) return;
    pos += dir * speed * dt;
    if (pos > 1) { pos = 1; dir = -1; } else if (pos < 0) { pos = 0; dir = 1; }
    needle.style.left = `${pos * 100}%`;
  };
  raf = requestAnimationFrame(loop);
  const stop = () => {
    if (performance.now() < frozen) return;
    frozen = performance.now() + 450;
    if (pos >= z0 && pos <= z0 + 0.14) {
      got++; hits.textContent = `${got} / ${need}`; sound(700 + got * 100);
      zone.classList.add('ok'); setTimeout(() => zone.classList.remove('ok'), 400);
      if (got >= need) { cancelAnimationFrame(raf); setTimeout(done, 300); return; }
      speed += 0.15;
      setTimeout(place, 420);
    } else { sound(160); needle.classList.add('bad'); setTimeout(() => needle.classList.remove('bad'), 400); }
  };
  const btn = box.querySelector<HTMLButtonElement>('.ds-hold')!;
  btn.addEventListener('pointerdown', (e) => { e.preventDefault(); stop(); });
  const onKey = (e: KeyboardEvent) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); stop(); } };
  window.addEventListener('keydown', onKey);
  return () => { cancelAnimationFrame(raf); window.removeEventListener('keydown', onKey); };
}

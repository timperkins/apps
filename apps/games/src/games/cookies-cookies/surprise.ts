// The sparkle cookie: every minute or so one pops up for a few seconds. Tap it for one of four surprises,
// so the game keeps doing something new however many cookies you have.

export interface SurpriseHost {
  /** The part of the screen it floats over (needs a CSS position). */
  stage: HTMLElement;
  made: () => number;
  perSec: () => number;
  perTap: () => number;
  earn: (n: number) => void;
  fmt: (n: number) => string;
  /** A frenzy started or ended, so what everything makes has changed. */
  changed: () => void;
  sound: (won: boolean) => void;
}

const FRENZY = { mult: 7, secs: 20 }, SHOWS = 12, RAIN_SECS = 9, ORDER_SECS = 15, ORDER_TAPS = 30;
const CUSTOMERS = ['A hungry pirate', 'The school', 'A birthday party', 'A little ghost', 'The mayor', 'A sleepy bear'];

export function surprises(o: SurpriseHost) {
  const layer = document.createElement('div');
  layer.className = 'cc-surprise';
  layer.innerHTML = '<button class="cc-sparkle" hidden aria-label="Sparkle cookie">🍪</button><div class="cc-news" role="status" hidden></div>';
  o.stage.appendChild(layer);
  const btn = layer.querySelector<HTMLButtonElement>('.cc-sparkle')!, news = layer.querySelector<HTMLElement>('.cc-news')!;

  let nextIn = 30 + Math.random() * 20, showing = 0, frenzy = 0, rain = 0, dropIn = 0, newsT = 0, last = -1;
  let order: { who: string; left: number; taps: number } | null = null;
  const drops: { el: HTMLButtonElement; y: number; speed: number }[] = [];

  const say = (html: string, secs = 4) => { news.innerHTML = html; news.hidden = false; newsT = secs; };
  /** So many seconds of cookies, or that many taps early on. */
  const worth = (secs: number, taps: number) => Math.max(o.perSec() * secs, o.perTap() * taps);

  function drop() {
    const el = document.createElement('button');
    el.className = 'cc-drop';
    el.textContent = '🍪';
    el.setAttribute('aria-label', 'Falling cookie');
    el.style.left = `${8 + Math.random() * 80}%`;
    const d = { el, y: -10, speed: 26 + Math.random() * 16 };
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const v = worth(8, 8);
      o.earn(v);
      o.sound(false);
      say(`<b>+${o.fmt(v)}</b>`, 1.2);
      remove(d);
    });
    layer.appendChild(el);
    drops.push(d);
  }
  function remove(d: (typeof drops)[number]) {
    d.el.remove();
    const i = drops.indexOf(d);
    if (i >= 0) drops.splice(i, 1);
  }

  function open() {
    showing = 0;
    btn.hidden = true;
    o.sound(true);
    // never the same surprise twice in a row
    let kind = Math.floor(Math.random() * 4);
    if (kind === last) kind = (kind + 1) % 4;
    last = kind;
    if (kind === 0) {
      frenzy = FRENZY.secs;
      o.changed();
    } else if (kind === 1) {
      rain = RAIN_SECS;
      say('<b>🌧️ Cookie rain!</b> Tap them as they fall.');
    } else if (kind === 2) {
      order = { who: CUSTOMERS[Math.floor(Math.random() * CUSTOMERS.length)], left: ORDER_SECS, taps: 0 };
    } else {
      const v = worth(90, 60);
      o.earn(v);
      say(`<b>✨ Lucky batch!</b> +${o.fmt(v)} cookies`);
    }
  }
  btn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); open(); });

  return {
    /** Multiplies what everything makes while a frenzy is on. */
    mult: () => (frenzy > 0 ? FRENZY.mult : 1),
    /** The big cookie was tapped. */
    tapped() { if (order) order.taps++; },
    step(dt: number) {
      if (newsT > 0 && (newsT -= dt) <= 0) news.hidden = true;
      if (frenzy > 0) {
        frenzy -= dt;
        say(`<b>🔥 Cookie frenzy ×${FRENZY.mult}!</b> ${Math.max(0, Math.ceil(frenzy))}s`, 0.5);
        if (frenzy <= 0) o.changed();
      }
      if (order) {
        order.left -= dt;
        if (order.taps >= ORDER_TAPS) {
          const v = worth(180, 120);
          o.earn(v);
          o.sound(true);
          say(`<b>📦 Order done!</b> +${o.fmt(v)} cookies`);
          order = null;
        } else if (order.left <= 0) {
          say('The order got cold. There will be another one!');
          order = null;
        } else say(`<b>📦 ${order.who} needs cookies!</b> Tap ${ORDER_TAPS - order.taps} more · ${Math.ceil(order.left)}s`, 0.5);
      }
      if (rain > 0) {
        rain -= dt;
        dropIn -= dt;
        if (dropIn <= 0) { dropIn = 0.45; drop(); }
      }
      for (const d of [...drops]) {
        d.y += d.speed * dt;
        if (d.y > 100) remove(d); else d.el.style.top = `${d.y}%`;
      }
      if (showing > 0) {
        showing -= dt;
        if (showing <= 0) btn.hidden = true;
        return;
      }
      if (frenzy > 0 || order || rain > 0 || o.made() < 50) return;
      nextIn -= dt;
      if (nextIn > 0) return;
      nextIn = 60 + Math.random() * 45;
      showing = SHOWS;
      btn.style.left = `${12 + Math.random() * 66}%`;
      btn.style.top = `${26 + Math.random() * 44}%`;
      btn.hidden = false;
    },
    /** DEV only: show the next one now. */
    soon() { nextIn = 0; },
    stop() { layer.remove(); },
  };
}

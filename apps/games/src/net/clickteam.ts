// Playing a tap-and-buy game with friends (Tim: "Even clicker games"). Everyone keeps their own game and their own
// save. While you're together:
//   - your friends' taps pop up on your screen in their colors, and each one gives you a quarter of one of your taps
//   - everyone's taps fill one team meter; when it's full, everyone gets a minute of work
//   - the 🎁 button shows what everyone has and sends presents (gifts.ts)
//   - the scoreboard is a race: how much each of you made since you came in
// The shared clicker() in ../hub/mods/clicker.ts uses this, so a game built on that needs nothing else.
import { giftBox, type GiftGame } from './gifts';
import { together } from './together';

export interface ClickTeamOpts {
  game: string;
  /** The part of the screen that gets tapped (needs a CSS position). */
  stage: HTMLElement;
  /** Everything ever made. */
  made(): number;
  perSec(): number;
  perTap(): number;
  earn(n: number): void;
  fmt(n: number): string;
  /** What friends can see and give you. */
  gifts: GiftGame;
}

/** Taps a friend can send in a second: more than that is a robot. */
const MOST = 12;
const PER_PLAYER = 60;

export function clickTeam(o: ClickTeamOpts) {
  const layer = document.createElement('div');
  layer.className = 'tg-taps';
  o.stage.append(layer);
  let taps = 0, meter = 0, start = NaN, waiting = 0, last = { x: 0.5, y: 0.5 };
  const heard = new Map<number, { at: number; n: number }>();
  const root = o.stage.closest<HTMLElement>('.game-root') ?? o.stage;
  const friends = together<object>(root, { game: o.game, format: o.fmt, onChange: () => drawMeter() });
  friends.playing(true);
  const stopGifts = giftBox(friends, root, o.gifts);
  const bar = document.createElement('div');
  bar.className = 'tg-meter';
  bar.innerHTML = '<b></b><i><u></u></i>';
  friends.side.append(bar);

  const need = () => PER_PLAYER * friends.count;
  function drawMeter() {
    if (!bar) return;
    bar.hidden = friends.count < 2;
    bar.querySelector('b')!.textContent = `Team taps ${Math.min(meter, need())}/${need()}`;
    bar.querySelector('u')!.style.width = `${Math.min(100, (meter / need()) * 100)}%`;
  }
  function fill(n: number) {
    meter += n;
    if (meter >= need() && friends.isHost) { friends.send('team-full'); full(); }
    drawMeter();
  }
  function full() {
    meter = 0;
    const v = Math.max(o.perSec() * 60, o.perTap() * 60);
    o.earn(v);
    friends.say(`🎉 Team bonus! +${o.fmt(v)} for everyone`);
    drawMeter();
  }
  friends.listen('team-full', full);
  friends.listen<{ n: number; x: number; y: number }>('taps', (from, d) => {
    const now = performance.now(), h = heard.get(from.id) ?? { at: now, n: 0 };
    if (now - h.at > 1000) { h.at = now; h.n = 0; }
    const n = Math.min(Math.max(0, Math.floor(Number(d?.n) || 0)), MOST - h.n);
    h.n += n;
    heard.set(from.id, h);
    if (n <= 0) return;
    const got = o.perTap() * 0.25 * n;
    if (Number.isFinite(got) && got > 0) o.earn(got);
    fill(n);
    if (layer.childElementCount > 14 || document.hidden) return;
    const el = document.createElement('span');
    el.style.cssText = `left:${clamp(d.x) * 100}%;top:${clamp(d.y) * 100}%;--c:${from.color}`;
    el.textContent = `👆 ${from.name}`;
    layer.append(el);
    setTimeout(() => el.remove(), 700);
  });
  const clamp = (v: unknown) => Math.min(0.95, Math.max(0.05, Number(v) || 0.5));
  const onDown = (e: PointerEvent) => {
    const r = o.stage.getBoundingClientRect();
    if (r.width && r.height) last = { x: +((e.clientX - r.left) / r.width).toFixed(3), y: +((e.clientY - r.top) / r.height).toFixed(3) };
  };
  o.stage.addEventListener('pointerdown', onDown, true);

  // its own timer, so a game only has to call tapped() and stop()
  const timer = setInterval(() => {
    // beside the thing you tap, so on a phone it stays off the shop
    const r = o.stage.getBoundingClientRect();
    if (r.height) friends.side.style.top = `${Math.round(Math.max(r.top + r.height * 0.55, 120))}px`;
    const m = o.made();
    // a new game (a prestige, a reset) starts the count again
    if (Number.isNaN(start) || m < start) start = m;
    friends.score(m - start);
    if (++waiting < 2 || !taps) return;
    waiting = 0;
    const n = Math.min(taps, 4);
    taps = Math.max(0, Math.min(8, taps - n));
    if (friends.count > 1) { friends.send('taps', { n, ...last }); fill(n); }
  }, 150);
  drawMeter();

  return {
    friends,
    /** The player tapped the thing. */
    tapped() { taps++; },
    stop() { clearInterval(timer); stopGifts(); o.stage.removeEventListener('pointerdown', onDown, true); friends.close(); layer.remove(); },
  };
}

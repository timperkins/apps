// Shared mods and Advanced mode for the tap-and-buy games: power cards, a raider to chase off and quick tap
// challenges. A game multiplies what it makes by income() and what a tap gives by tapPower(), calls tapped() on
// every tap and step(dt) every frame. The mods themselves are listed as CLICKER in ./special.ts.
import { clickTeam } from '../../net/clickteam';
import type { GiftGame } from '../../net/gifts';
import { onBoost } from '../boosts';
import { advanced, currentGame, gameEvent, modOn, offerCards, onMods, perk, resetPerks, type Card } from './state';

export interface ClickerGame {
  /** The part of the screen the raider walks across (needs a CSS position). */
  stage: HTMLElement;
  /** What you collect, like "goo". */
  thing: string;
  raider: { name: string; skin: string; shirt: string; legs: string; eyes?: string };
  have(): number;
  /** Everything ever made. */
  made(): number;
  perSec(): number;
  perTap(): number;
  earn(n: number): void;
  lose(n: number): void;
  /** One tap, as if the player did it. */
  tap(): void;
  fmt(n: number): string;
  /** Called when income() or tapPower() may have changed. */
  changed?(): void;
  /** What friends can see in your game and give you. */
  gifts: GiftGame;
}

const CARDS: Card[] = [
  { id: 'c-more', icon: '📈', name: 'Hard workers', note: 'Everything you own makes 50% more.' },
  { id: 'c-tap', icon: '👆', name: 'Golden finger', note: 'Taps give twice as much.' },
  { id: 'c-auto', icon: '🤖', name: 'Tapping robot', note: 'Taps for you, twice a second.', max: 4 },
  { id: 'c-guard', icon: '🛡️', name: 'Guard dog', note: 'Raiders are slower and drop more.', max: 3 },
  { id: 'c-quiz', icon: '🏅', name: 'Champion tapper', note: 'Tap challenges pay twice as much.', max: 3 },
  { id: 'c-gift', icon: '🎁', name: 'Surprise box', note: 'Two minutes of work, right now.' },
];
const QUIZ_TIME = 10;

function figure(r: ClickerGame['raider']) {
  return `<svg viewBox="0 0 60 80"><rect x="2" y="26" width="20" height="24" rx="6" fill="#c79a4a"/><rect x="9" y="22" width="7" height="7" rx="2" fill="#8a6526"/>
    <g class="clk-legs"><rect x="21" y="58" width="11" height="20" rx="2" fill="${r.legs}"/><rect x="34" y="58" width="11" height="20" rx="2" fill="${r.legs}"/></g>
    <rect x="19" y="30" width="28" height="30" rx="3" fill="${r.shirt}"/><rect x="13" y="32" width="8" height="24" rx="3" fill="${r.skin}"/><rect x="45" y="32" width="8" height="24" rx="3" fill="${r.skin}"/>
    <rect x="20" y="6" width="26" height="25" rx="4" fill="${r.skin}"/><rect x="20" y="13" width="26" height="8" fill="#1d2028"/>
    <rect x="29" y="15" width="4" height="4" fill="${r.eyes ?? '#fff'}"/><rect x="38" y="15" width="4" height="4" fill="${r.eyes ?? '#fff'}"/></svg>`;
}

export function clicker(o: ClickerGame) {
  resetPerks();
  const layer = document.createElement('div');
  layer.className = 'clk';
  layer.innerHTML = `<div class="clk-say" hidden></div><div class="clk-quiz" hidden><b></b><i><u></u></i></div>
    <button class="clk-raider" hidden aria-label="${o.raider.name}"><span><u></u></span>${figure(o.raider)}</button>`;
  o.stage.append(layer);
  const say = layer.querySelector<HTMLElement>('.clk-say')!, quizEl = layer.querySelector<HTMLElement>('.clk-quiz')!;
  const body = layer.querySelector<HTMLButtonElement>('.clk-raider')!;
  const bar = body.querySelector<HTMLElement>('u')!, quizText = quizEl.querySelector('b')!, quizBar = quizEl.querySelector<HTMLElement>('u')!;
  let raider: { x: number; dir: number; hp: number; max: number } | null = null;
  let quiz: { left: number; taps: number; need: number } | null = null;
  let raiderIn = 25, quizIn = 55, autoT = 0, sayT = 0, next = 0;

  const tell = (html: string) => { say.innerHTML = html; say.hidden = false; sayT = 3.5; };
  const prize = (secs: number, taps: number) => Math.max(o.perSec() * secs, o.perTap() * taps, 25);
  onBoost('cash', () => { o.earn(prize(300, 100)); }); // bought with O-coins

  const onHit = (e: Event) => {
    e.preventDefault(); e.stopPropagation();
    if (!raider) return;
    raider.hp -= modOn('mega') ? 4 : 1;
    body.classList.remove('hit'); void body.offsetWidth; body.classList.add('hit');
    if (raider.hp > 0) return;
    const v = prize(60, 30) * (1 + perk('c-guard') * 0.5);
    o.earn(v);
    gameEvent('ko');
    tell(`<b>${o.raider.name} caught!</b> +${o.fmt(v)} ${o.thing}`);
    raider = null; body.hidden = true;
  };
  body.addEventListener('pointerdown', onHit);
  const eat = (e: Event) => e.stopPropagation();
  body.addEventListener('click', eat);

  function stepRaider(dt: number) {
    if (!raider) {
      raiderIn -= dt;
      if (raiderIn > 0 || o.made() < 100) return;
      raiderIn = 45 + Math.random() * 30;
      const dir = Math.random() < 0.5 ? 1 : -1, max = 6 + Math.min(10, Math.floor(Math.log10(o.made() + 1)));
      raider = { x: dir > 0 ? 0 : 1, dir, hp: max, max };
      body.hidden = false;
      tell(`<b>${o.raider.name}!</b> Tap it before it gets away with your ${o.thing}!`);
    }
    const r = raider;
    r.x += (r.dir / (13 + perk('c-guard') * 4)) * dt;
    body.style.left = `${(r.x * 100).toFixed(2)}%`;
    body.style.setProperty('--dir', String(r.dir));
    bar.style.width = `${(r.hp / r.max) * 100}%`;
    if (r.x >= 0 && r.x <= 1) return;
    const v = Math.min(o.have() * 0.05, prize(120, 20));
    o.lose(v);
    tell(`${o.raider.name} got away with ${o.fmt(v)} ${o.thing}!`);
    raider = null; body.hidden = true;
  }

  function stepQuiz(dt: number) {
    if (!quiz) {
      quizIn -= dt;
      if (quizIn > 0) return;
      quizIn = 70 + Math.random() * 40;
      quiz = { left: QUIZ_TIME, taps: 0, need: 35 };
    }
    quiz.left -= dt;
    const won = quiz.taps >= quiz.need;
    if (won) {
      const v = prize(120, 80) * (1 + perk('c-quiz'));
      o.earn(v);
      gameEvent('win');
      tell(`<b>🏅 Challenge done!</b> +${o.fmt(v)} ${o.thing}`);
    } else if (quiz.left <= 0) tell('So close! Try the next challenge.');
    if (won || quiz.left <= 0) { quiz = null; quizEl.hidden = true; return; }
    quizEl.hidden = false;
    quizText.textContent = `Tap ${quiz.need - quiz.taps} more times! ${Math.ceil(quiz.left)}s`;
    quizBar.style.width = `${(quiz.left / QUIZ_TIME) * 100}%`;
  }

  const team = clickTeam({ game: currentGame(), stage: o.stage, made: o.made, perSec: o.perSec, perTap: o.perTap, earn: o.earn, fmt: o.fmt, gifts: o.gifts });
  const stopMods = onMods(() => o.changed?.());
  return {
    /** Multiplies what everything makes. */
    income: () => (1 + perk('c-more') * 0.5) * (modOn('rich') ? 5 : 1),
    /** Multiplies what one tap gives, on top of income(). */
    tapPower: () => Math.pow(2, perk('c-tap')) * (modOn('mega') ? 4 : 1),
    /** The player tapped. */
    tapped() { team.tapped(); if (quiz) quiz.taps++; },
    step(dt: number) {
      dt = Math.min(dt, 0.25);
      const auto = perk('c-auto') * 2 + (modOn('auto') ? 8 : 0);
      autoT += dt * auto;
      while (autoT >= 1) { autoT--; const q = quiz; quiz = null; o.tap(); quiz = q; }
      if (sayT > 0 && (sayT -= dt) <= 0) say.hidden = true;
      if (!advanced()) {
        if (raider || quiz) { raider = quiz = null; body.hidden = quizEl.hidden = true; }
        return;
      }
      stepRaider(dt);
      stepQuiz(dt);
      const tens = Math.floor(Math.log10(o.made() + 1));
      if (!next) next = Math.max(3, tens + 1);
      else if (tens >= next) {
        next = tens + 1;
        offerCards(`${o.fmt(o.made())} ${o.thing} made!`, CARDS, (id) => { if (id === 'c-gift') o.earn(prize(120, 100)); o.changed?.(); });
      }
    },
    stop() { stopMods(); team.stop(); layer.remove(); },
  };
}

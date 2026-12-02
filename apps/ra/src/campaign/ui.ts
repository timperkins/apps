// The campaign's screens, at /campaign: pick a side (and a difficulty), the
// campaign's missions in order, the briefing before each one, and while it
// is played the objectives panel, messages from your commander, and the
// debrief when it ends. main.ts starts the mission itself.
import './campaign.css';
import { ui } from '../sfx';
import { settings } from '../settings';
import { SIDES, type Side } from '../v2/sides';
import { CAMPAIGNS, campaignOf } from './missions';
import { loadProgress, medalOf, saveProgress, unlocked, type MissionRecord, type Progress } from './progress';
import { DIFFICULTIES, type Campaign, type Difficulty, type Mission } from './types';
import { openingObjectives, type ObjectiveState, type Stats } from './director';

export interface MenuHooks {
  play(m: Mission, d: Difficulty): void;
  preview(m: Mission): HTMLCanvasElement;
  leave(): void; // back to the landing page
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};
const button = (text: string, cls = '', onClick?: () => void): HTMLButtonElement => {
  const b = el('button', cls, text);
  b.type = 'button';
  if (onClick)
    b.addEventListener('click', () => {
      ui('ui_click');
      onClick();
    });
  return b;
};
const still = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

// A won mission's medal: bronze, silver or gold for the hardest difficulty
// it was won on, with a star when every bonus objective was done too.
function medal(rec: MissionRecord, bonusOf: number): HTMLElement {
  const { metal, star } = medalOf(rec, bonusOf);
  const m = el('span', `medal ${metal.toLowerCase()}${star ? ' star' : ''}`);
  m.title = `${metal} medal: won on ${DIFFICULTIES.find((d) => d.id === (rec.difficulty ?? 'normal'))?.name}${star ? ', every bonus objective done' : ''}`;
  m.setAttribute('aria-label', m.title);
  if (star) m.textContent = '★';
  return m;
}

export const clock = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// ---------- The menu: sides, missions, briefing ----------

export class CampaignMenu {
  readonly el = el('div');
  private progress: Progress = loadProgress();
  private typing = 0;
  private voice: HTMLAudioElement | null = null;
  private stopVoice: (() => void) | null = null;

  constructor(private hooks: MenuHooks) {
    this.el.id = 'campaign';
    this.el.hidden = true;
    document.body.append(this.el);
  }

  hide(): void {
    this.el.hidden = true;
    clearInterval(this.typing);
    this.hush();
  }

  /** The side picker. */
  sides(): void {
    this.progress = loadProgress();
    const box = this.frame('Campaign', () => this.hooks.leave(), 'Back to the lobby');
    box.append(el('p', 'lead', 'Halcyon is at war. The settled coast runs on ore, and the Dominion wants it. Choose a side.'));
    const cards = el('div', 'sides');
    for (const c of CAMPAIGNS) {
      const won = c.missions.filter((m) => this.progress.missions[m.id]?.won).length;
      const card = button('', `side side-${c.side}`, () => this.missions(c.side));
      card.append(el('span', 'who', SIDES[c.side].name), el('span', 'title', c.title), el('span', 'blurb', c.blurb), el('span', 'count', won ? `${won} of ${c.missions.length} won` : `${c.missions.length} missions`));
      cards.append(card);
    }
    box.append(cards, this.difficultyRow());
    this.open(box);
  }

  private difficultyRow(): HTMLElement {
    const row = el('div', 'diff');
    row.setAttribute('role', 'radiogroup');
    row.setAttribute('aria-label', 'Difficulty');
    row.append(el('span', 'label', 'Difficulty'));
    const seg = el('span', 'seg');
    const blurb = el('span', 'blurb');
    const draw = () => {
      seg.replaceChildren(
        ...DIFFICULTIES.map((d) => {
          const b = button(d.name, '', () => {
            this.progress = { ...this.progress, difficulty: d.id };
            saveProgress(this.progress);
            draw();
          });
          b.setAttribute('role', 'radio');
          b.setAttribute('aria-checked', String(d.id === this.progress.difficulty));
          if (d.id === this.progress.difficulty) blurb.textContent = d.blurb;
          return b;
        }),
      );
    };
    draw();
    row.append(seg, blurb);
    return row;
  }

  /** A side's missions, in order: won, next up, or not yet open. Two
   * missions with the same number are a choice of one or the other. */
  missions(side: Side): void {
    this.progress = loadProgress();
    const c = campaignOf(side);
    const box = this.frame(c.title, () => this.sides(), 'Back to the sides');
    box.classList.add(`side-${side}`);
    box.append(el('p', 'lead', `${SIDES[side].name} campaign. ${c.blurb}`));
    const path = el('ol', 'route');
    const steps = [...new Set(c.missions.map((m) => m.n))];
    let nextShown = false;
    for (const n of steps) {
      const group = c.missions.filter((m) => m.n === n);
      const open = unlocked(this.progress, c.missions, group[0].id);
      const won = group.some((m) => this.progress.missions[m.id]?.won);
      const next = open && !won && !nextShown;
      if (next) nextShown = true;
      const li = el('li', won ? 'won' : next ? 'next' : open ? 'open' : 'locked');
      if (group.length > 1) {
        li.classList.add('choice');
        li.append(el('div', 'pick', open ? 'Choose one' : 'A choice of two missions'));
      }
      const row = el('div', 'opts');
      for (const m of group) {
        const rec = this.progress.missions[m.id];
        const b = button('', 'stop', open ? () => this.briefing(m) : undefined);
        b.disabled = !open;
        const text = el('span', 'text');
        text.append(el('span', 'title', m.title), el('span', 'place', open ? m.place : 'Win the mission before to open this one'));
        const tag = el('span', 'tag', rec?.won ? `Won${rec.best !== undefined ? ` · ${clock(rec.best)}` : ''}` : next ? 'Next' : open ? '' : 'Locked');
        b.append(el('span', 'num', String(m.n)), text);
        if (rec?.won) b.append(medal(rec, m.objectives.filter((o) => o.bonus).length));
        b.append(tag);
        row.append(b);
      }
      li.append(row);
      path.append(li);
    }
    box.append(path);
    if (!nextShown && steps.every((n) => c.missions.some((m) => m.n === n && this.progress.missions[m.id]?.won))) box.append(el('p', 'more', 'The campaign is won. Replay any mission, or try it on a harder difficulty.'));
    this.open(box);
  }

  /** What your commander tells you before a mission. */
  briefing(m: Mission): void {
    const c = campaignOf(m.side);
    const box = this.frame(`Mission ${m.n}: ${m.title}`, () => this.missions(m.side), 'Back to the missions');
    box.classList.add('brief', `side-${m.side}`);
    const top = el('div', 'top');
    const map = el('div', 'map');
    map.append(this.hooks.preview(m));
    const key = el('div', 'key');
    key.innerHTML = '<i class="you"></i> You · <i class="foe"></i> Enemy';
    map.append(key);
    const words = el('div', 'words');
    const from = el('div', 'from', `From ${c.commander}`);
    const vo = button('', 'vo', () => (this.voice ? this.hush() : this.speak(m, vo)));
    from.append(vo);
    words.append(el('div', 'place', m.place), from);
    const paras = m.briefing.map((t) => {
      const p = el('p');
      p.dataset.text = t;
      return p;
    });
    words.append(...paras);
    top.append(map, words);
    const objs = el('div', 'objs');
    objs.append(el('div', 'h', 'Objectives'));
    const ul = el('ul');
    for (const o of openingObjectives(m)) ul.append(el('li', o.bonus ? 'bonus' : '', o.bonus ? `Bonus: ${o.text}` : o.text));
    objs.append(ul);
    if (m.hint) objs.append(el('div', 'hint', m.hint));
    const go = button('Start mission', 'go', () => this.hooks.play(m, this.progress.difficulty));
    const diff = el('span', 'dnote', `Difficulty: ${DIFFICULTIES.find((d) => d.id === this.progress.difficulty)?.name ?? 'Normal'}`);
    const foot = el('div', 'foot');
    foot.append(diff, go);
    box.append(top, objs, foot);
    this.open(box);
    this.type(paras, words);
    this.speak(m, vo);
    go.focus({ preventScroll: true });
  }

  // The commander reads the briefing aloud (public/briefing/<id>.mp3), at the
  // Voices volume. The button beside their name stops it or plays it again.
  private speak(m: Mission, btn: HTMLButtonElement): void {
    this.hush();
    const show = (on: boolean) => {
      btn.textContent = on ? '■' : '▶';
      btn.title = on ? 'Stop the briefing' : 'Hear the briefing';
      btn.setAttribute('aria-label', btn.title);
    };
    show(false);
    const vol = 0.9 * settings().voice ** 2;
    if (vol <= 0 || typeof Audio === 'undefined') return;
    const a = new Audio(`${import.meta.env.BASE_URL}briefing/${m.id}.mp3?v=${__AUDIO_V__}`);
    a.volume = Math.min(1, vol);
    const stop = () => {
      if (this.voice !== a) return;
      this.voice = null;
      this.stopVoice = null;
      a.pause();
      show(false);
    };
    a.addEventListener('ended', stop);
    a.addEventListener('error', stop);
    this.voice = a;
    this.stopVoice = stop;
    show(true);
    // a browser that won't play before a tap just leaves the button to start it
    a.play().catch(stop);
  }

  private hush(): void {
    this.stopVoice?.();
  }

  // The briefing types itself out; a tap shows it all at once.
  private type(paras: HTMLParagraphElement[], area: HTMLElement): void {
    clearInterval(this.typing);
    const all = () => {
      clearInterval(this.typing);
      for (const p of paras) p.textContent = p.dataset.text ?? '';
    };
    if (still()) return all();
    let i = 0;
    let n = 0;
    this.typing = window.setInterval(() => {
      const p = paras[i];
      if (!p) return all();
      const t = p.dataset.text ?? '';
      n = Math.min(t.length, n + 3);
      p.textContent = t.slice(0, n);
      if (n >= t.length) {
        i++;
        n = 0;
      }
    }, 22);
    area.addEventListener('click', all, { once: true });
  }

  private frame(title: string, back: () => void, backLabel: string): HTMLDivElement {
    const box = el('div', 'box');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', title);
    const head = el('div', 'head');
    const b = button('', 'back', back);
    b.innerHTML = '<span aria-hidden="true">&lsaquo;</span>';
    b.title = backLabel;
    b.setAttribute('aria-label', backLabel);
    head.append(b, el('span', 'title', title));
    box.append(head);
    return box;
  }

  private open(box: HTMLElement): void {
    clearInterval(this.typing);
    this.hush();
    this.el.replaceChildren(box);
    this.el.hidden = false;
    this.el.scrollTop = 0;
    ui('ui_panel');
  }

  /** A win, kept, and the progress now. */
  get state(): Progress {
    return this.progress;
  }
  set state(p: Progress) {
    this.progress = p;
    saveProgress(p);
  }
}

// ---------- In the mission: objectives, messages, debrief ----------

export interface EndHooks {
  next?: () => void; // on to the next mission (after a win, if there is one)
  retry: () => void;
  map: () => void; // back to the campaign's missions
  medal?: { metal: string; star: boolean }; // what this win earned
}

export class MissionHud {
  private panel = el('div');
  private list = el('ul');
  private toggle = button('', 'tgl');
  private comms = el('div');
  private end = el('div');
  private sayT = 0;
  private queue: [string, string][] = [];

  constructor(private campaign: Campaign) {
    this.panel.id = 'objPanel';
    this.toggle.setAttribute('aria-expanded', 'true');
    this.toggle.addEventListener('click', () => {
      clearTimeout(this.foldT);
      this.setOpen(this.panel.classList.contains('shut'));
    });
    this.panel.append(this.toggle, this.list);
    this.comms.id = 'comms';
    this.comms.hidden = true;
    this.comms.setAttribute('role', 'status');
    this.comms.setAttribute('aria-live', 'polite');
    this.end.id = 'debrief';
    this.end.hidden = true;
    document.body.append(this.panel, this.comms, this.end);
    this.setOpen(true);
  }

  /** The mission has started: on a phone the objectives fold away after a while (a tap opens them). */
  begin(): void {
    if (typeof matchMedia !== 'undefined' && matchMedia('(max-width: 640px)').matches) this.foldT = window.setTimeout(() => this.setOpen(false), 12000);
  }
  private foldT = 0;

  remove(): void {
    clearTimeout(this.sayT);
    clearTimeout(this.foldT);
    this.panel.remove();
    this.comms.remove();
    this.end.remove();
  }

  private setOpen(open: boolean): void {
    this.panel.classList.toggle('shut', !open);
    this.toggle.setAttribute('aria-expanded', String(open));
    this.toggle.textContent = open ? 'Objectives ▾' : 'Objectives ▸';
  }

  objectives(list: ObjectiveState[]): void {
    this.list.replaceChildren(
      ...list.map((o) => {
        const li = el('li', `${o.done ? 'done' : ''} ${o.bonus ? 'bonus' : ''}`.trim());
        li.append(el('i', 'box', o.done ? '✓' : ''), el('span', '', o.bonus ? `Bonus: ${o.text}` : o.text));
        return li;
      }),
    );
  }

  /** A message from your commander (or, with no one named, from the mission). */
  say(who: string, text: string): void {
    this.queue.push([who, text]);
    if (this.comms.hidden) this.next();
  }
  private next(): void {
    const m = this.queue.shift();
    if (!m) {
      this.comms.hidden = true;
      return;
    }
    const [who, text] = m;
    this.comms.replaceChildren();
    if (who) this.comms.append(el('div', 'who', who));
    this.comms.append(el('div', 'text', text));
    this.comms.classList.toggle('sys', !who);
    this.comms.hidden = false;
    ui(who ? 'ui_panel' : 'ui_ready');
    clearTimeout(this.sayT);
    this.sayT = window.setTimeout(() => this.next(), Math.min(9000, 2500 + text.length * 45));
  }

  /** The debrief: how it went, and where to go from here. */
  over(won: boolean, why: string, s: Stats, hooks: EndHooks): void {
    clearTimeout(this.sayT);
    this.comms.hidden = true;
    const card = el('div', `card ${won ? 'won' : 'lost'}`);
    card.append(el('div', 't', won ? 'Mission accomplished' : 'Mission failed'), el('div', 's', why));
    const dl = el('dl');
    const row = (k: string, v: string) => dl.append(el('dt', '', k), el('dd', '', v));
    row('Time', clock(s.time));
    row('Enemy units destroyed', String(s.killed));
    row('Enemy buildings destroyed', String(s.razed));
    row('Units lost', String(s.lost));
    if (s.bonusOf) row('Bonus objectives', `${s.bonus} of ${s.bonusOf}`);
    if (won && hooks.medal) row('Medal', `${hooks.medal.metal}${hooks.medal.star ? ' with a star' : ''}`);
    card.append(dl);
    const foot = el('div', 'foot');
    if (won && hooks.next) foot.append(button('Next mission', 'go', hooks.next));
    foot.append(button(won ? 'Play again' : 'Try again', won ? '' : 'go', hooks.retry), button(`${this.campaign.title}`, '', hooks.map));
    card.append(foot);
    this.end.replaceChildren(card);
    this.end.hidden = false;
    ui(won ? 'ui_ready' : 'ui_error');
    (foot.querySelector('.go') as HTMLButtonElement | null)?.focus({ preventScroll: true });
  }
}

import { puff } from './real';

// Levels for a game: which ones there are, which one is picked, which ones this device has opened, and the weather
// and time of day each one is played in. Winning a level opens the next.

export type Mood = 'day' | 'dawn' | 'dusk' | 'night' | 'rain' | 'storm' | 'snow' | 'blizzard' | 'fog' | 'embers' | 'sand' | 'toxic';

export interface Stage {
  name: string;
  /** What is new here, in a few words. */
  note: string;
  mood?: Mood;
}

const CSS = `
.stages{display:grid;grid-template-columns:48px 1fr 48px;gap:8px;align-items:center;padding:8px;border-radius:14px;background:rgba(0,0,0,.38);box-shadow:inset 0 1px 0 rgba(255,255,255,.14),0 2px 8px rgba(0,0,0,.35);text-align:center;color:#fff}
.stages button{width:48px;min-width:0;height:48px;margin:0;padding:0;border:0;border-radius:12px;background:rgba(255,255,255,.16);color:#fff;font:700 26px/1 system-ui,sans-serif;cursor:pointer}
.stages button:disabled{opacity:.25;cursor:default}
.stages b{display:block;font-size:17px;line-height:1.2}
.stages small{display:block;margin-top:2px;font-size:13px;line-height:1.3;opacity:.82}
.stages i{display:flex;justify-content:center;flex-wrap:wrap;gap:5px;margin-top:6px}
.stages s{width:8px;height:8px;border-radius:50%;background:rgba(255,255,255,.22)}
.stages s.open{background:rgba(255,255,255,.6)}
.stages s.won{background:#f2b632}
.stages s.on{outline:2px solid #fff;outline-offset:1px}
`;

export class Campaign {
  /** The level that is picked, from 0. */
  pick = 0;
  /** Called when another level is picked. */
  onPick?: () => void;
  private won: number;
  private box = document.createElement('div');

  /** Shows the picker just before `before`. `id` names the saved progress. */
  constructor(
    private id: string,
    readonly stages: readonly Stage[],
    before?: Element | null,
  ) {
    this.won = this.read();
    this.pick = this.open;
    if (!before) return;
    if (!document.getElementById('stages-css')) {
      const st = document.createElement('style');
      st.id = 'stages-css';
      st.textContent = CSS;
      document.head.append(st);
    }
    this.box.className = 'stages';
    this.box.innerHTML = '<button type="button" aria-label="Level before">‹</button><div aria-live="polite"><b></b><small></small><i aria-hidden="true"></i></div><button type="button" aria-label="Next level">›</button>';
    const [back, on] = this.box.querySelectorAll('button');
    back.onclick = () => this.choose(this.pick - 1);
    on.onclick = () => this.choose(this.pick + 1);
    this.box.querySelector('i')!.append(...stages.map(() => document.createElement('s')));
    before.before(this.box);
    this.show();
  }

  private read() {
    try {
      const n = Number(localStorage.getItem(`${this.id}-levels`));
      return Number.isFinite(n) ? Math.max(0, Math.min(this.stages.length, Math.floor(n))) : 0;
    } catch {
      return 0;
    }
  }

  /** The last level that can be played. */
  get open() {
    return Math.min(this.won, this.stages.length - 1);
  }

  get stage() {
    return this.stages[this.pick];
  }

  /** "Level 3: Night river" */
  title(i = this.pick) {
    return `Level ${i + 1}: ${this.stages[i].name}`;
  }

  /** Names a saved record so that each level has its own (level 1 keeps the name the game always used). */
  key(name: string, i = this.pick) {
    return i ? `${name}-level-${i + 1}` : name;
  }

  choose(i: number) {
    this.pick = Math.max(0, Math.min(this.open, i));
    this.show();
  }

  /** Level `i` was beaten. Opens and picks the one after it, and says whether there is one. */
  win(i: number): boolean {
    if (i + 1 > this.won) {
      this.won = i + 1;
      try {
        localStorage.setItem(`${this.id}-levels`, String(this.won));
      } catch {
        /* private browsing: progress lasts until the page closes */
      }
    }
    const more = i + 1 < this.stages.length;
    this.pick = more ? i + 1 : i;
    this.show();
    return more;
  }

  private show() {
    if (!this.box.firstChild) return;
    const [back, on] = this.box.querySelectorAll('button');
    back.disabled = this.pick === 0;
    on.disabled = this.pick >= this.open;
    this.box.querySelector('b')!.textContent = this.title();
    this.box.querySelector('small')!.textContent = this.stage.note;
    this.box.querySelectorAll('s').forEach((s, i) => (s.className = `${i < this.won ? 'won' : i <= this.open ? 'open' : ''}${i === this.pick ? ' on' : ''}`));
    this.onPick?.();
  }
}

// ---- weather and time of day ----

/** What the light does to every color (multiplied over the picture). */
const LIGHT: Partial<Record<Mood, string>> = {
  dawn: '#ffd9c4',
  dusk: '#eba58a',
  night: '#6f7fb4',
  rain: '#a3b0bd',
  storm: '#7a87a0',
  snow: '#dfe8f2',
  blizzard: '#c3cfdd',
  fog: '#ccd3d4',
  embers: '#e39a7c',
  sand: '#ecc58e',
  toxic: '#b4cf8e',
};

const frac = (n: number) => n - Math.floor(n);
/** The same "random" number every time for the same n. */
const hash = (n: number) => frac(Math.sin(n * 127.1) * 43758.5453);

/**
 * Lays the weather over a finished picture. t is in seconds; `scroll` makes it drift as the view moves, and
 * `tint` is how strongly it colors the picture (less for games that are already dark).
 */
export function weather(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, mood: Mood = 'day', scroll = 0, tint = 1) {
  const tone = LIGHT[mood];
  if (!tone) return;
  ctx.save();
  ctx.globalAlpha = tint;
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = tone;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  if (mood === 'rain' || mood === 'storm') {
    const n = mood === 'storm' ? 110 : 70;
    ctx.strokeStyle = 'rgba(214,226,238,0.34)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const near = 0.6 + hash(i) * 0.7;
      const x = frac(hash(i + 9) - (scroll * near) / w - t * 0.12) * (w + 80) - 40;
      const y = frac(hash(i + 31) + t * 1.7 * near) * (h + 60) - 40;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 5 * near, y + 24 * near);
    }
    ctx.stroke();
    if (mood === 'storm') {
      // a flicker of lightning every few seconds, soft enough not to dazzle
      const beat = t % 7;
      if (beat < 0.35) {
        ctx.fillStyle = `rgba(214,224,255,${0.22 * (1 - beat / 0.35)})`;
        ctx.fillRect(0, 0, w, h);
      }
    }
  } else if (mood === 'snow' || mood === 'blizzard') {
    const n = mood === 'snow' ? 60 : 130;
    const wind = mood === 'snow' ? 0.03 : 0.3;
    ctx.fillStyle = 'rgba(250,252,255,0.85)';
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const near = 0.4 + hash(i) * 0.9;
      const x = frac(hash(i + 9) - (scroll * near) / w - t * wind * near + Math.sin(t + i) * 0.01) * (w + 20) - 10;
      const y = frac(hash(i + 31) + t * 0.16 * near) * (h + 20) - 10;
      ctx.moveTo(x + near * 2, y);
      ctx.arc(x, y, near * 2, 0, 7);
    }
    ctx.fill();
  } else if (mood === 'fog' || mood === 'sand' || mood === 'toxic') {
    const c = mood === 'fog' ? '#dfe5e6' : mood === 'sand' ? '#d9b27a' : '#a9c26a';
    for (let i = 0; i < 9; i++) {
      const r = Math.max(w, h) * (0.2 + hash(i) * 0.16);
      const x = frac(hash(i + 5) - (scroll * 0.3) / w - t * (mood === 'sand' ? 0.09 : 0.015)) * (w + r * 2) - r;
      puff(ctx, x, h * (0.25 + hash(i + 17) * 0.7), r, c, mood === 'toxic' ? 0.13 : 0.2);
    }
  } else if (mood === 'embers') {
    for (let i = 0; i < 36; i++) {
      const near = 0.5 + hash(i) * 0.9;
      const x = frac(hash(i + 9) - (scroll * near) / w + Math.sin(t * 0.7 + i) * 0.02) * w;
      const up = frac(hash(i + 31) + t * 0.09 * near);
      ctx.fillStyle = `rgba(255,${130 + Math.floor(hash(i + 3) * 80)},50,${0.8 * (1 - up)})`;
      ctx.fillRect(x, h * (1 - up), near * 2.4, near * 2.4);
    }
  }
  ctx.restore();
}

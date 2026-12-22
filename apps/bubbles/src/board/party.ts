// The over-the-top celebration for checking off a to-do: a crowd of little stick figures pops up
// along the bottom of the screen, clapping, jumping for joy and waving tiny flags, while confetti
// cannons fire from both corners and a cheer bounces across the middle. Checking off more while
// the crowd is still up keeps them there and turns the cheer into a combo.

const INK = '#3f453f';
const COLORS = ['#e07a5f', '#f2c14e', '#81b29a', '#7aa6c2', '#b48ead', '#f4a6a6', '#9fc48a'];
const CHEERS = ['Woohoo!', 'You did it!', 'Nailed it!', 'Hooray!', 'Look at you go!', 'Amazing!', 'Crushed it!', 'Yesss!'];
const COMBOS = ['', '', 'Double!', 'Triple!', 'Unstoppable!', 'On fire!', 'Legendary!'];
const RAINBOW = ['#e9573f', '#f29a2e', '#e8c22c', '#4caf7a', '#3d8fd1', '#9b59c9', '#e75a9c'];
const SHOUTS = ['Yay!', 'Woo!', 'Go you!', 'Bravo!', 'Wow!', 'Hooray!'];

/** How long the crowd stays up after the latest check-off, in ms. */
const STAY = 8000;

type Arms = 'clap' | 'cheer' | 'flag';

const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
const rand = (min: number, max: number) => min + Math.random() * (max - min);

let crowd: HTMLElement | null = null;
let hideTimer = 0;
let combo = 0;
let lastAt = 0;

function reducedMotion(): boolean {
  return matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** One stick figure as SVG. Limbs move with SMIL so they stay in step with the jump. */
export function fanSvg(arms: Arms, jump: boolean, opts: { hat?: string; flag?: string; dur?: number } = {}): string {
  const dur = opts.dur ?? 0.6;
  const loop = `dur="${dur}s" repeatCount="indefinite"`;
  const spline = 'calcMode="spline" keyTimes="0;0.5;1" keySplines="0.2 0.7 0.4 1;0.6 0 0.8 0.3"';

  const legs = jump
    ? `<path d="M30 78 L21 104 M30 78 L39 104"><animate attributeName="d" values="M30 78 L21 104 M30 78 L39 104;M30 78 L17 92 M30 78 L43 92;M30 78 L21 104 M30 78 L39 104" ${spline} ${loop}/></path>`
    : `<path d="M30 78 L21 104 M30 78 L39 104"/>`;

  let armsSvg = '';
  if (arms === 'clap') {
    // Upper arms out to the elbows, forearms swinging in until the hands meet in front.
    const fast = `dur="0.34s" repeatCount="indefinite"`;
    armsSvg = `
      <path d="M30 52 L19 62 M30 52 L41 62"/>
      <g><path d="M19 62 L29 55"/><animateTransform attributeName="transform" type="rotate" values="-42 19 62;0 19 62;-42 19 62" ${fast}/></g>
      <g><path d="M41 62 L31 55"/><animateTransform attributeName="transform" type="rotate" values="42 41 62;0 41 62;42 41 62" ${fast}/></g>
      <g class="clap-spark" stroke="#f2c14e" stroke-width="2.5" opacity="0">
        <path d="M30 47 L30 43 M24 49 L21 46 M36 49 L39 46"/>
        <animate attributeName="opacity" values="0;0;1;0" keyTimes="0;0.4;0.5;1" ${fast}/>
      </g>`;
  } else if (arms === 'cheer') {
    armsSvg = `
      <g><path d="M30 52 L16 34"/><animateTransform attributeName="transform" type="rotate" values="0 30 52;-18 30 52;0 30 52" ${loop}/></g>
      <g><path d="M30 52 L44 34"/><animateTransform attributeName="transform" type="rotate" values="0 30 52;18 30 52;0 30 52" ${loop}/></g>`;
  } else {
    // One arm waving, the other holding a tiny flag that flaps on its pole.
    const flag = opts.flag ?? pick(COLORS);
    const wave = `dur="0.7s" repeatCount="indefinite"`;
    armsSvg = `
      <g><path d="M30 52 L17 42"/><animateTransform attributeName="transform" type="rotate" values="10 30 52;-25 30 52;10 30 52" ${wave}/></g>
      <g>
        <path d="M30 52 L42 38"/>
        <path d="M42 41 L42 6" stroke-width="2.5"/>
        <path d="M42 6 Q50 2 58 7 L58 18 Q50 13 42 17 Z" fill="${flag}" stroke-width="2">
          <animate attributeName="d" values="M42 6 Q50 2 58 7 L58 18 Q50 13 42 17 Z;M42 6 Q50 11 58 5 L58 16 Q50 21 42 17 Z;M42 6 Q50 2 58 7 L58 18 Q50 13 42 17 Z" dur="0.45s" repeatCount="indefinite"/>
        </path>
        <animateTransform attributeName="transform" type="rotate" values="-14 30 52;16 30 52;-14 30 52" ${wave}/>
      </g>`;
  }

  const happyEyes = Math.random() < 0.5;
  const eyes = happyEyes
    ? `<path d="M23.5 33 Q26 29.5 28.5 33 M31.5 33 Q34 29.5 36.5 33" stroke-width="2"/>`
    : `<circle cx="26" cy="32" r="1.9" fill="${INK}" stroke="none"/><circle cx="34" cy="32" r="1.9" fill="${INK}" stroke="none"/>`;
  const hat = opts.hat
    ? `<path d="M22 27 L30 6 L38 27 Z" fill="${opts.hat}" stroke-width="2"/><circle cx="30" cy="6" r="3.2" fill="#fffaf0" stroke-width="1.5"/>`
    : '';

  const body = `
    ${legs}
    <path d="M30 44 L30 78"/>
    ${armsSvg}
    <circle cx="30" cy="34" r="10" fill="#fffaf0"/>
    ${eyes}
    <circle cx="22.5" cy="37.5" r="2.3" fill="#f4a6a6" stroke="none" opacity="0.8"/>
    <circle cx="37.5" cy="37.5" r="2.3" fill="#f4a6a6" stroke="none" opacity="0.8"/>
    <path d="M25.5 37 Q30 43.5 34.5 37 Z" fill="${INK}" stroke-width="1.5"/>
    ${hat}`;

  const jumpAnim = jump
    ? `<animateTransform attributeName="transform" type="translate" values="0 0;0 -30;0 0" ${spline} ${loop}/>`
    : `<animateTransform attributeName="transform" type="translate" values="0 0;0 -3;0 0" dur="0.34s" repeatCount="indefinite"/>`;

  return `<svg viewBox="0 0 60 108" width="74" height="133" aria-hidden="true" overflow="visible"
    fill="none" stroke="${INK}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">
    <g>${body}${jumpAnim}</g></svg>`;
}

/** The mix of fans: at least one clapper, one jumper and one flag waver, the rest random. */
function lineup(count: number): { arms: Arms; jump: boolean }[] {
  const fans: { arms: Arms; jump: boolean }[] = [
    { arms: 'clap', jump: false },
    { arms: 'cheer', jump: true },
    { arms: 'flag', jump: Math.random() < 0.5 },
  ];
  while (fans.length < count) {
    const arms = pick<Arms>(['clap', 'clap', 'cheer', 'flag']);
    fans.push({ arms, jump: arms === 'cheer' ? true : arms === 'flag' ? Math.random() < 0.4 : false });
  }
  return fans.sort(() => Math.random() - 0.5);
}

function showCrowd(): HTMLElement {
  if (crowd) return crowd;
  const el = document.createElement('div');
  el.className = 'party-crowd';
  el.setAttribute('aria-hidden', 'true');
  const count = Math.max(5, Math.min(12, Math.floor(innerWidth / 72)));
  for (const [i, fan] of lineup(count).entries()) {
    const div = document.createElement('div');
    div.className = `party-fan ${fan.arms}`;
    const scale = rand(0.8, 1.1);
    div.style.setProperty('--s', scale.toFixed(2));
    div.innerHTML = fanSvg(fan.arms, fan.jump, {
      hat: Math.random() < 0.45 ? pick(COLORS) : undefined,
      dur: rand(0.5, 0.7),
    });
    el.append(div);
    div.animate(
      [
        { transform: `translateY(130%) scale(${scale})` },
        { transform: `translateY(-8%) scale(${scale})`, offset: 0.7 },
        { transform: `translateY(0) scale(${scale})` },
      ],
      { duration: 480, delay: i * 45 + rand(0, 60), easing: 'cubic-bezier(0.3, 1.4, 0.5, 1)', fill: 'backwards' },
    );
  }
  document.body.append(el);
  crowd = el;
  return el;
}

function hideCrowd() {
  const el = crowd;
  if (!el) return;
  crowd = null;
  combo = 0;
  const fans = [...el.querySelectorAll<HTMLElement>('.party-fan')];
  const anims = fans.map((fan, i) =>
    fan.animate([{ transform: `translateY(0) scale(${fan.style.getPropertyValue('--s')})` }, { transform: `translateY(140%) scale(${fan.style.getPropertyValue('--s')})` }], {
      duration: 380,
      delay: i * 30,
      easing: 'cubic-bezier(0.5, 0, 0.8, 0.4)',
      fill: 'forwards',
    }).finished,
  );
  el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, delay: 400, fill: 'forwards' });
  void Promise.all(anims).finally(() => el.remove());
}

/** Speech bubbles and floating claps from a few fans. */
function fanChatter(el: HTMLElement) {
  const fans = [...el.querySelectorAll<HTMLElement>('.party-fan')];
  for (const fan of fans.sort(() => Math.random() - 0.5).slice(0, 2)) {
    const shout = document.createElement('span');
    shout.className = 'party-shout';
    shout.textContent = pick(SHOUTS);
    fan.append(shout);
    shout
      .animate(
        [
          { transform: 'translate(-50%, 10px) scale(0)', opacity: 0 },
          { transform: 'translate(-50%, 0) scale(1.15)', opacity: 1, offset: 0.15 },
          { transform: 'translate(-50%, 0) scale(1)', opacity: 1, offset: 0.25 },
          { transform: 'translate(-50%, -10px) scale(1)', opacity: 1, offset: 0.85 },
          { transform: 'translate(-50%, -16px) scale(0.9)', opacity: 0 },
        ],
        { duration: 4200, delay: rand(150, 500), easing: 'ease-out', fill: 'backwards' },
      )
      .finished.then(() => shout.remove());
  }
  for (const fan of fans.filter((f) => f.classList.contains('clap'))) {
    for (let k = 0; k < 2; k++) {
      const clap = document.createElement('span');
      clap.className = 'party-float';
      clap.textContent = pick(['👏', '👏', '✨', '💖']);
      fan.append(clap);
      const drift = rand(-30, 30);
      clap
        .animate(
          [
            { transform: 'translate(-50%, 0) scale(0.5)', opacity: 0 },
            { transform: `translate(calc(-50% + ${drift / 3}px), -30px) scale(1.1)`, opacity: 1, offset: 0.25 },
            { transform: `translate(calc(-50% + ${drift}px), -110px) scale(0.9)`, opacity: 0 },
          ],
          { duration: 1400, delay: 200 + k * 600 + rand(0, 200), easing: 'ease-out', fill: 'backwards' },
        )
        .finished.then(() => clap.remove());
    }
  }
}

/** A cheer whose letters bounce, in the middle of the screen. */
function banner(text: string, color: string) {
  document.querySelector('.party-banner')?.remove();
  const el = document.createElement('div');
  el.className = 'party-banner';
  el.setAttribute('role', 'status');
  el.style.setProperty('--accent', color);
  const offset = Math.floor(Math.random() * RAINBOW.length);
  for (const [i, ch] of [...text].entries()) {
    const span = document.createElement('span');
    span.textContent = ch === ' ' ? '\u00a0' : ch;
    span.style.color = RAINBOW[(i + offset) % RAINBOW.length];
    el.append(span);
    span.animate(
      [{ transform: 'translateY(0)' }, { transform: 'translateY(-14px) rotate(-6deg)' }, { transform: 'translateY(0)' }],
      { duration: 520, delay: 350 + i * 45, iterations: 3, easing: 'ease-in-out' },
    );
  }
  document.body.append(el);
  el.animate(
    [
      { transform: 'translate(-50%, -50%) scale(0.2) rotate(-12deg)', opacity: 0 },
      { transform: 'translate(-50%, -50%) scale(1.25) rotate(4deg)', opacity: 1, offset: 0.12 },
      { transform: 'translate(-50%, -50%) scale(1) rotate(-2deg)', opacity: 1, offset: 0.2 },
      { transform: 'translate(-50%, -50%) scale(1.04) rotate(1deg)', opacity: 1, offset: 0.85 },
      { transform: 'translate(-50%, -60%) scale(0.9)', opacity: 0 },
    ],
    { duration: 2300, easing: 'ease-out', fill: 'forwards' },
  ).finished.then(() => el.remove());
}

/** Confetti fired up and inwards from both bottom corners, falling back with a bit of gravity. */
function cannons(color: string) {
  const colors = [color, ...COLORS, '#ffffff'];
  const bits = ['🎉', '⭐', '✨', '🎊', '💫', '🌟'];
  for (const side of [-1, 1]) {
    const x0 = side < 0 ? 0 : innerWidth;
    const y0 = innerHeight;
    for (let i = 0; i < 44; i++) {
      const p = document.createElement('span');
      p.className = 'confetti';
      if (i % 7 === 0) {
        p.textContent = pick(bits);
        p.classList.add('emoji');
      } else {
        p.style.background = pick(colors);
        p.style.borderRadius = i % 3 ? '2px' : '50%';
        if (i % 4 === 0) p.style.width = '5px';
      }
      p.style.left = `${x0}px`;
      p.style.top = `${y0}px`;
      document.body.append(p);
      const angle = (rand(55, 80) * Math.PI) / 180;
      const speed = rand(0.55, 1) * innerHeight;
      const vx = -side * Math.cos(angle) * speed * rand(0.5, 1.1);
      const vy = -Math.sin(angle) * speed;
      const gravity = -vy / 1.1;
      const spin = rand(-900, 900);
      // Points along a parabola: up fast, topping out just past halfway, then falling back.
      const frames = [0, 0.2, 0.45, 0.7, 1].map((t) => ({
        transform: `translate(calc(-50% + ${vx * t}px), calc(-50% + ${vy * t + gravity * t * t}px)) rotate(${spin * t}deg)`,
        opacity: t > 0.8 ? 0 : 1,
        offset: t,
      }));
      p.animate(frames, { duration: rand(1600, 2400), delay: rand(0, 220), easing: 'linear', fill: 'backwards' }).finished.then(() =>
        p.remove(),
      );
    }
  }
}

/** The whole celebration. Safe to call again while one is running: it builds into a combo. */
export function throwParty(color: string) {
  const now = performance.now();
  combo = crowd && now - lastAt < STAY ? combo + 1 : 1;
  lastAt = now;
  const solid = color.replace(/[\d.]+\)$/, '1)');
  const cheer = combo >= 2 ? COMBOS[Math.min(combo, COMBOS.length - 1)] || `Combo x${combo}!` : pick(CHEERS);
  banner(cheer, solid);
  starCameo();
  navigator.vibrate?.([25, 60, 25, 60, 40]);
  if (reducedMotion()) return;
  const el = showCrowd();
  fanChatter(el);
  cannons(solid);
  clearTimeout(hideTimer);
  hideTimer = window.setTimeout(hideCrowd, STAY);
}

// ---- A movie-star cameo --------------------------------------------------------------------------
// An original cartoon star (no real person's likeness) strolls on, winks and gives a thumbs up,
// with a line of encouragement that nods to a famous film.

/**
 * Characters from Tim's favourite films pop in to cheer: original cartoon figures dressed as a
 * nod to each film (not the actors), with a line adapted from the film.
 */
interface Character {
  film: string;
  lines: string[];
  skin: string;
  /** Sleeve colour of the raised arm. */
  sleeve: string;
  /** Drawn behind the head (long hair, capes, hoods). */
  back?: string;
  /** The body, below the neck. */
  body: string;
  /** Hair or hats, drawn over the head. */
  top: string;
  /** Glasses, masks or beards, drawn over the face. */
  face?: string;
  /** What the raised hand holds; a thumbs up when missing. */
  prop?: string;
}

const THUMB = (skin: string) =>
  `<rect x="96" y="70" width="17" height="17" rx="6" fill="${skin}"/><rect x="100" y="56" width="7" height="17" rx="3.5" fill="${skin}"/>`;
const FIST = (skin: string) => `<rect x="96" y="72" width="17" height="15" rx="6" fill="${skin}"/>`;

export const CHARACTERS: Character[] = [
  {
    film: 'Cool Runnings',
    lines: ['Feel the rhythm, feel the rhyme. That to-do got done on time!', 'Bobsled time? No, done time!'],
    skin: '#8a5a3c',
    sleeve: '#f2c230',
    body: `<path d="M28 150 Q32 104 60 100 Q88 104 92 150 Z" fill="#f2c230"/>
      <path d="M40 104 L58 150 M80 104 L62 150" stroke="#1f8a4c" stroke-width="7"/>
      <path d="M40 104 L58 150 M80 104 L62 150" stroke="${INK}" stroke-width="1" fill="none" opacity="0.4"/>`,
    top: `<path d="M31 60 Q30 30 60 29 Q90 30 89 60 L82 56 Q60 46 38 56 Z" fill="#f2c230"/>
      <path d="M46 31 Q60 26 74 31 L72 52 Q60 48 48 52 Z" fill="#1f8a4c" stroke="none"/>
      <path d="M31 60 Q30 30 60 29 Q90 30 89 60 L82 56 Q60 46 38 56 Z" fill="none"/>`,
  },
  {
    film: 'Monty Python and the Holy Grail',
    lines: [
      'We are the knights who say… NICE!',
      'Your to-do was but a flesh wound. Now it’s done!',
      'Bring out your… finished tasks!',
    ],
    skin: '#f3c7a1',
    sleeve: '#9aa3a8',
    body: `<path d="M28 150 Q32 104 60 100 Q88 104 92 150 Z" fill="#9aa3a8"/>
      <path d="M40 106 L80 106 L78 150 L42 150 Z" fill="#fffaf0"/>
      <path d="M60 110 L60 146 M48 124 L72 124" stroke="#c0392b" stroke-width="6"/>`,
    top: `<path d="M30 66 Q28 30 60 28 Q92 30 90 66 L84 66 Q84 40 60 40 Q36 40 36 66 Z" fill="#b8c0c4"/>
      <path d="M60 28 L60 40" stroke-width="2"/>`,
    face: `<path d="M48 76 Q60 82 72 76" fill="none" stroke="#8a5a3c" stroke-width="3"/>`,
    // Coconut halves, clip-clop.
    prop: `<g class="clop"><path d="M92 82 a10 10 0 0 1 20 0 Z" fill="#7a4e2d"/><path d="M92 82 a10 10 0 0 1 20 0" fill="none"/>
      <path d="M94 92 a10 10 0 0 0 20 0 Z" fill="#7a4e2d"/><path d="M98 92 L110 92" stroke="#f5efe3" stroke-width="2"/></g>`,
  },
  {
    film: 'Harry Potter',
    lines: ['Ten points to you!', 'Mischief managed, and so is that to-do!', 'That was properly magical. Brilliant!'],
    skin: '#f6d3b3',
    sleeve: '#26262e',
    body: `<path d="M26 150 Q30 104 60 100 Q90 104 94 150 Z" fill="#26262e"/>
      <path d="M48 101 L60 120 L72 101 Z" fill="#fffaf0"/>
      <path d="M44 100 Q60 112 76 100 L78 108 Q60 120 42 108 Z" fill="#8e1c1c"/>
      <path d="M50 104 L50 112 M58 106 L58 115 M66 106 L66 114 M73 103 L73 110" stroke="#e8b923" stroke-width="3"/>
      <path d="M44 108 L40 140 L50 140 L50 110 Z" fill="#8e1c1c"/>
      <path d="M41 120 L50 120 M41 130 L50 130" stroke="#e8b923" stroke-width="3"/>`,
    top: [30, 38, 46, 54, 62, 70, 78, 86, 90].map((x, i) => `<path d="M${x - 6} ${50 - (i % 3) * 3} L${x} ${30 + (i % 2) * 5} L${x + 6} ${50 - (i % 2) * 4} Z" fill="#2a1f1a"/>`).join('') + `<path d="M34 52 Q34 32 60 31 Q86 32 86 52 Q72 42 60 44 Q46 42 34 52 Z" fill="#2a1f1a"/>`,
    face: `<circle cx="50" cy="60" r="8" fill="none" stroke-width="2.5"/><circle cx="70" cy="60" r="8" fill="none" stroke-width="2.5"/><path d="M58 60 L62 60"/>
      <path d="M62 42 l3 4 l-3 2 l3 4" fill="none" stroke="#c0392b" stroke-width="2"/>`,
    prop: `${FIST('#f6d3b3')}<path d="M104 74 L120 40" stroke="#5a3a22" stroke-width="4"/>
      <g class="sparkle" fill="#fff8d0" stroke="#f2c14e" stroke-width="1.5"><path d="M120 36 l3 -7 l3 7 l7 3 l-7 3 l-3 7 l-3 -7 l-7 -3 Z"/></g>`,
  },
  {
    film: 'The Lord of the Rings',
    lines: [
      'A to-do is never late. You finished precisely when you meant to.',
      'One does not simply finish a to-do… but you did!',
      'Even the smallest task can change the course of the day.',
    ],
    skin: '#f0cfb4',
    sleeve: '#8d9498',
    body: `<path d="M24 150 Q30 104 60 100 Q90 104 96 150 Z" fill="#8d9498"/>
      <path d="M58 101 L58 150" stroke="#6d7478" stroke-width="2"/>`,
    top: `<path d="M18 52 Q60 40 102 52 Q60 58 18 52 Z" fill="#7d8488"/>
      <path d="M36 50 Q50 10 84 -8 Q74 20 84 50 Z" fill="#8d9498"/>`,
    face: `<path d="M36 68 Q38 116 60 126 Q82 116 84 68 Q72 80 60 78 Q48 80 36 68 Z" fill="#e4e2dc"/>
      <path d="M46 74 Q60 70 74 74" fill="none" stroke="#e4e2dc" stroke-width="5"/>`,
    prop: `${FIST('#f0cfb4')}<path d="M104 150 L106 30 Q110 22 116 28" stroke="#6b4a2b" stroke-width="5" fill="none"/>`,
  },
  {
    film: 'Star Trek',
    lines: ['Make it so. And you did!', 'Engage! To-do complete, Captain.', 'That was highly… logical. Well done.'],
    skin: '#e8b48f',
    sleeve: '#d9a521',
    body: `<path d="M28 150 Q32 104 60 100 Q88 104 92 150 Z" fill="#d9a521"/>
      <path d="M44 103 Q60 112 76 103" fill="none" stroke="#1d1d24" stroke-width="5"/>
      <path d="M70 116 L74 108 L78 116 L74 114 Z" fill="#e8c66a"/>`,
    top: `<path d="M32 56 Q30 30 60 30 Q90 30 88 56 Q84 40 60 40 Q40 40 32 56 Z" fill="#3a2a22"/>`,
  },
  {
    film: 'Star Wars',
    lines: ['Do, or do not. You did!', 'The Force is strong with this to-do list.', 'May the focus be with you. Always.'],
    skin: '#e8b48f',
    sleeve: '#6b4a2b',
    back: `<path d="M22 150 Q22 96 34 80 L86 80 Q98 96 98 150 Z" fill="#6b4a2b"/>`,
    body: `<path d="M30 150 Q34 104 60 100 Q86 104 90 150 Z" fill="#e6d7b8"/>
      <path d="M48 101 L60 130 L72 101" fill="none" stroke="#cdbb95" stroke-width="3"/>
      <path d="M34 132 L86 132" stroke="#6b4a2b" stroke-width="6"/>`,
    top: `<path d="M32 58 Q28 28 62 28 Q92 30 88 58 Q78 40 62 42 Q46 40 32 58 Z" fill="#7a5233"/>`,
    prop: `${FIST('#e8b48f')}<path d="M104 76 L104 86" stroke="#9aa3a8" stroke-width="6"/>
      <path class="blade" d="M104 72 L104 18" stroke="#7fd4ff" stroke-width="7"/>
      <path d="M104 72 L104 18" stroke="#ffffff" stroke-width="2.5"/>`,
  },
  {
    film: 'Pride and Prejudice',
    lines: [
      'It is a truth universally acknowledged that you just crushed it.',
      'You have bewitched this to-do list, body and soul.',
      'I declare, after all, there is no enjoyment like finishing!',
    ],
    skin: '#f6d3b3',
    sleeve: '#f1e4d0',
    back: `<path d="M34 60 Q30 92 40 100 L80 100 Q90 92 86 60 Z" fill="#6a4128"/>`,
    body: `<path d="M30 150 Q36 108 60 100 Q84 108 90 150 Z" fill="#f1e4d0"/>
      <path d="M42 112 Q60 118 78 112" fill="none" stroke="#7d9fb8" stroke-width="5"/>`,
    top: `<path d="M24 62 Q22 22 60 20 Q98 22 96 62 Q86 40 60 38 Q34 40 24 62 Z" fill="#e9d6a6"/>
      <path d="M30 56 Q60 46 90 56" fill="none" stroke="#7d9fb8" stroke-width="4"/>
      <path d="M36 48 Q46 36 60 38 Q48 42 44 52 Z" fill="#6a4128" stroke="none"/>
      <path d="M26 62 Q20 86 34 96 M94 62 Q100 86 86 96" fill="none" stroke="#7d9fb8" stroke-width="3"/>`,
    prop: `${FIST('#f6d3b3')}<path d="M104 78 L88 52 A30 30 0 0 1 122 50 Z" fill="#f4c4c4"/>
      <path d="M104 78 L94 52 M104 78 L104 48 M104 78 L114 50" fill="none" stroke-width="1.5"/>`,
  },
  {
    film: 'The Mask of Zorro',
    lines: ['Z is for “zat one’s done!”', 'A swish, a flourish… and the to-do falls!', 'Olé! Another task, conquered.'],
    skin: '#d9a07a',
    sleeve: '#1d1d24',
    back: `<path d="M26 150 Q24 100 40 92 L80 92 Q96 100 94 150 Z" fill="#1d1d24"/>`,
    body: `<path d="M30 150 Q34 104 60 100 Q86 104 90 150 Z" fill="#26262e"/>
      <path d="M32 130 Q60 138 88 130 L88 138 Q60 146 32 138 Z" fill="#b23a48"/>`,
    top: `<path d="M14 44 Q60 32 106 44 Q60 52 14 44 Z" fill="#1d1d24"/>
      <path d="M38 42 Q40 18 60 16 Q80 18 82 42 Z" fill="#1d1d24"/>`,
    face: `<path d="M34 56 Q46 50 60 56 Q74 50 86 56 L86 66 Q74 62 60 66 Q46 62 34 66 Z" fill="#1d1d24"/>
      <path d="M34 60 L22 66 M86 60 L98 54" stroke="#1d1d24" stroke-width="4"/>
      <path d="M50 76 Q60 74 70 76" fill="none" stroke="#2a1f1a" stroke-width="3"/>`,
    prop: `${FIST('#d9a07a')}<path d="M104 80 L130 14" stroke="#c9ced3" stroke-width="3"/>
      <path d="M96 80 Q104 70 112 80" fill="none" stroke="#e8b923" stroke-width="3"/>`,
  },
];

export function characterSvg(c: Character): string {
  // Masks and big glasses hide the wink, so those characters just grin.
  const eyes = c.face?.includes('r="8"') || c.film === 'The Mask of Zorro'
    ? c.film === 'The Mask of Zorro'
      ? `<circle cx="50" cy="60" r="2.6" fill="#fff" stroke="none"/><circle cx="70" cy="60" r="2.6" fill="#fff" stroke="none"/>`
      : `<circle cx="50" cy="60" r="3" fill="${INK}" stroke="none"/><circle cx="70" cy="60" r="3" fill="${INK}" stroke="none"/>`
    : `<circle cx="50" cy="60" r="3.2" fill="${INK}" stroke="none"/>
      <circle cx="70" cy="60" r="3.2" fill="${INK}" stroke="none">
        <animate attributeName="opacity" values="1;1;0;0;1" keyTimes="0;0.3;0.32;0.55;0.57" dur="2.8s" fill="freeze"/>
      </circle>
      <path d="M65 61 Q70 56 75 61" fill="none" opacity="0">
        <animate attributeName="opacity" values="0;0;1;1;0" keyTimes="0;0.3;0.32;0.55;0.57" dur="2.8s" fill="freeze"/>
      </path>`;
  return `<svg viewBox="0 0 130 150" width="130" height="150" aria-hidden="true" overflow="visible">
    <g stroke="${INK}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round">
      ${c.back ?? ''}
      ${c.body}
      <rect x="53" y="84" width="14" height="18" rx="5" fill="${c.skin}"/>
      <circle cx="60" cy="62" r="27" fill="${c.skin}"/>
      <circle cx="43" cy="69" r="4" fill="#f4a6a6" stroke="none" opacity="0.6"/>
      <circle cx="77" cy="69" r="4" fill="#f4a6a6" stroke="none" opacity="0.6"/>
      ${eyes}
      <path d="M47 71 Q60 85 73 71 Z" fill="#fff"/>
      <path d="M47 71 Q60 85 73 71" fill="none"/>
      ${c.face ?? ''}
      ${c.top}
      <g class="star-arm">
        <path d="M86 112 Q100 104 104 86" stroke="${c.sleeve}" stroke-width="11" fill="none"/>
        ${c.prop ?? THUMB(c.skin)}
      </g>
    </g>
  </svg>`;
}

/** A character from one of Tim's favourite films steps in with a line and a cheer, then bows out. */
export function starCameo() {
  document.querySelector('.star-cameo')?.remove();
  const character = pick(CHARACTERS);
  const line = pick(character.lines);
  const film = character.film;
  const el = document.createElement('div');
  el.className = 'star-cameo';
  el.setAttribute('role', 'status');
  el.innerHTML = `<div class="star-spot" aria-hidden="true"></div><div class="star-figure">${characterSvg(character)}</div>
    <div class="star-says"><p></p><small></small></div>`;
  el.querySelector('p')!.textContent = `“${line}”`;
  el.querySelector('small')!.textContent = `a little nod to ${film}`;
  document.body.append(el);
  const still = reducedMotion();
  el.animate(
    still
      ? [{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.9 }, { opacity: 0 }]
      : [
          { transform: 'translateX(120%) rotate(12deg)', opacity: 0 },
          { transform: 'translateX(-6%) rotate(-3deg)', opacity: 1, offset: 0.045 },
          { transform: 'translateX(0) rotate(0)', opacity: 1, offset: 0.07 },
          { transform: 'translateX(0) rotate(0)', opacity: 1, offset: 0.95 },
          { transform: 'translateX(120%) rotate(8deg)', opacity: 0 },
        ],
    // Stays about 8 seconds, long enough to read the line.
    { duration: 9000, easing: 'ease-out', fill: 'forwards' },
  ).finished.then(() => el.remove());
  if (still) return;
  el.querySelector('.star-arm')?.animate(
    [
      { transform: 'rotate(40deg)' },
      { transform: 'rotate(40deg)', offset: 0.15 },
      { transform: 'rotate(-8deg)', offset: 0.24 },
      { transform: 'rotate(4deg)', offset: 0.3 },
      { transform: 'rotate(0deg)' },
    ],
    { duration: 3200, easing: 'ease-out', fill: 'forwards' },
  );
  el.querySelector('.star-says')?.animate(
    [
      { transform: 'scale(0)', opacity: 0 },
      { transform: 'scale(0)', opacity: 0, offset: 0.12 },
      { transform: 'scale(1.08)', opacity: 1, offset: 0.2 },
      { transform: 'scale(1)', opacity: 1 },
    ],
    { duration: 3000, easing: 'ease-out', fill: 'forwards' },
  );
  // A few bright flashes, like a premiere.
  for (let i = 0; i < 5; i++) {
    const f = document.createElement('span');
    f.className = 'star-flash';
    f.style.left = `${rand(5, 95)}%`;
    f.style.top = `${rand(8, 70)}%`;
    document.body.append(f);
    f.animate([{ opacity: 0, transform: 'scale(0.4)' }, { opacity: 1, transform: 'scale(1)', offset: 0.2 }, { opacity: 0, transform: 'scale(1.4)' }], {
      duration: 420,
      delay: 300 + i * rand(150, 320),
      fill: 'both',
    }).finished.then(() => f.remove());
  }
}

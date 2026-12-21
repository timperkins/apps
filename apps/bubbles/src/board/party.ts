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
const STAY = 2600;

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
        { duration: 1800, delay: rand(150, 500), easing: 'ease-out', fill: 'backwards' },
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

const STAR_LINES: { line: string; film: string }[] = [
  { line: "You're gonna need a bigger to-do list!", film: 'Jaws' },
  { line: 'May the focus be with you.', film: 'Star Wars' },
  { line: 'To infinity and the next task!', film: 'Toy Story' },
  { line: 'You went the distance, champ!', film: 'Rocky' },
  { line: 'Just keep swimming. You’re crushing it!', film: 'Finding Nemo' },
  { line: 'Show me the progress! Oh wait, you just did.', film: 'Jerry Maguire' },
  { line: 'Houston, we have a success!', film: 'Apollo 13' },
  { line: 'There’s no place like done.', film: 'The Wizard of Oz' },
  { line: 'Hakuna matata. That one’s handled!', film: 'The Lion King' },
  { line: 'Here’s looking at you, kid. Nicely done.', film: 'Casablanca' },
  { line: 'Carpe diem! You seized it.', film: 'Dead Poets Society' },
  { line: 'I’ll be back… to cheer the next one.', film: 'The Terminator' },
  { line: 'Life is like a box of chocolates. You just finished one!', film: 'Forrest Gump' },
  { line: 'You’re the chosen one. Of getting things done.', film: 'The Matrix' },
  { line: 'Roads? Where you’re going, there are only more wins.', film: 'Back to the Future' },
  { line: 'Ogres have layers. So do to-do lists. Layer done!', film: 'Shrek' },
  { line: 'Just when you thought it was safe… another task, gone.', film: 'Jaws 2' },
  { line: 'Nobody puts a finished task in the corner!', film: 'Dirty Dancing' },
  { line: 'You is kind, you is smart, you is productive.', film: 'The Help' },
  { line: 'Adventure is out there. And you just found some.', film: 'Up' },
];

const SKIN = ['#f6d3b3', '#e8b48f', '#c98d63', '#9a6644', '#6f4a33', '#f3c7a1'];
const HAIR = ['#2f2420', '#5a3a22', '#c48a3a', '#e8c66a', '#8a2d1d', '#d9d4cc', '#1c1c24'];
const OUTFIT = ['#2b2d42', '#7b2d42', '#1f4e5f', '#5b3a7a', '#b23a48', '#d4a017'];

function starSvg(): string {
  const skin = pick(SKIN);
  const hair = pick(HAIR);
  const suit = pick(OUTFIT);
  const gown = Math.random() < 0.5;
  const hairStyle = Math.floor(Math.random() * 3);
  const hairBack =
    hairStyle === 2 ? `<path d="M30 60 Q28 30 60 28 Q92 30 90 60 L96 112 Q60 122 24 112 Z" fill="${hair}"/>` : '';
  const hairTop = [
    // A big swoop.
    `<path d="M32 58 Q28 26 62 26 Q92 28 88 56 Q80 38 62 40 Q52 34 40 46 Q36 50 32 58 Z" fill="${hair}"/>`,
    // Curls.
    [30, 40, 50, 60, 70, 80, 90].map((x, i) => `<circle cx="${x}" cy="${40 - Math.abs(3 - i) * -1.5 - (i % 2) * 4}" r="10" fill="${hair}"/>`).join(''),
    // Long hair with a side part.
    `<path d="M32 60 Q30 28 62 28 Q90 30 88 60 Q84 40 70 38 Q50 36 40 48 Z" fill="${hair}"/>`,
  ][hairStyle];
  const outfit = gown
    ? `<path d="M30 150 Q34 106 60 100 Q86 106 90 150 Z" fill="${suit}"/>
       <g fill="#fff" opacity="0.7">${[38, 50, 62, 74, 84].map((x, i) => `<circle cx="${x}" cy="${118 + (i % 2) * 14}" r="1.6"/>`).join('')}</g>
       <path d="M44 104 Q60 112 76 104" stroke="#f2c14e" stroke-width="3" fill="none"/>`
    : `<path d="M28 150 Q32 104 60 100 Q88 104 92 150 Z" fill="${suit}"/>
       <path d="M52 101 L60 128 L68 101 Z" fill="#fffaf0"/>
       <path d="M52 106 L60 110 L52 114 Z M68 106 L60 110 L68 114 Z" fill="#c0392b"/>`;
  return `<svg viewBox="0 0 130 150" width="130" height="150" aria-hidden="true" overflow="visible">
    <g stroke="${INK}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round">
      ${hairBack}
      ${outfit}
      <rect x="53" y="84" width="14" height="18" rx="5" fill="${skin}"/>
      <circle cx="60" cy="62" r="27" fill="${skin}"/>
      ${hairTop}
      <!-- Sunglasses pushed up on the head. -->
      <g transform="translate(0 -22)">
        <rect x="38" y="50" width="19" height="12" rx="5" fill="#1d1d24"/>
        <rect x="63" y="50" width="19" height="12" rx="5" fill="#1d1d24"/>
        <path d="M57 55 L63 55" />
      </g>
      <!-- Eyes: the right one winks. -->
      <circle cx="50" cy="60" r="3.2" fill="${INK}" stroke="none"/>
      <g>
        <circle cx="70" cy="60" r="3.2" fill="${INK}" stroke="none">
          <animate attributeName="opacity" values="1;1;0;0;1" keyTimes="0;0.3;0.32;0.55;0.57" dur="2.8s" fill="freeze"/>
        </circle>
        <path d="M65 61 Q70 56 75 61" fill="none" opacity="0">
          <animate attributeName="opacity" values="0;0;1;1;0" keyTimes="0;0.3;0.32;0.55;0.57" dur="2.8s" fill="freeze"/>
        </path>
      </g>
      <path d="M46 52 Q50 49 54 51 M66 51 Q70 48 74 51" fill="none" stroke-width="2"/>
      <circle cx="43" cy="68" r="4" fill="#f4a6a6" stroke="none" opacity="0.7"/>
      <circle cx="77" cy="68" r="4" fill="#f4a6a6" stroke="none" opacity="0.7"/>
      <!-- A big grin. -->
      <path d="M47 70 Q60 84 73 70 Z" fill="#fff"/>
      <path d="M47 70 Q60 84 73 70" fill="none"/>
      <!-- Thumbs up. -->
      <g class="star-arm">
        <path d="M86 112 Q100 104 104 86" stroke="${suit}" stroke-width="11" fill="none"/>
        <path d="M86 112 Q100 104 104 86" stroke="${INK}" stroke-width="2.5" fill="none" opacity="0"/>
        <rect x="96" y="70" width="17" height="17" rx="6" fill="${skin}"/>
        <rect x="100" y="56" width="7" height="17" rx="3.5" fill="${skin}"/>
      </g>
      <!-- Ting! -->
      <g fill="#fff8d0" stroke="#f2c14e" stroke-width="1.5" opacity="0">
        <path d="M80 74 l3 -7 l3 7 l7 3 l-7 3 l-3 7 l-3 -7 l-7 -3 Z"/>
        <animate attributeName="opacity" values="0;0;1;0" keyTimes="0;0.58;0.65;0.8" dur="2.8s" fill="freeze"/>
      </g>
    </g>
  </svg>`;
}

/** The star steps in with a line, winks and gives a thumbs up, then bows out. */
export function starCameo() {
  document.querySelector('.star-cameo')?.remove();
  const { line, film } = pick(STAR_LINES);
  const el = document.createElement('div');
  el.className = 'star-cameo';
  el.setAttribute('role', 'status');
  el.innerHTML = `<div class="star-spot" aria-hidden="true"></div><div class="star-figure">${starSvg()}</div>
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
          { transform: 'translateX(-6%) rotate(-3deg)', opacity: 1, offset: 0.1 },
          { transform: 'translateX(0) rotate(0)', opacity: 1, offset: 0.16 },
          { transform: 'translateX(0) rotate(0)', opacity: 1, offset: 0.88 },
          { transform: 'translateX(120%) rotate(8deg)', opacity: 0 },
        ],
    { duration: 3600, easing: 'ease-out', fill: 'forwards' },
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
  // Camera flashes from the paparazzi.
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

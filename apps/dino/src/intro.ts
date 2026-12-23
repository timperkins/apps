import { LOGO_PIC, MORPH_LOOKS, drawDino } from './art';
import { musicTime, playMusic, sfx, stopMusic, unlockAudio } from './audio';
import { blend, clouds, eyeball, fillOf, finish, glow, mountains, outline, puff, shadow, solid, tree, tube } from './real';

// The opening movie: a calm jungle, footsteps that shake the ground, birds flying off, and then a
// giant T-rex that stomps out and roars at the screen. It waits for a tap, so the sound can play.

type G = CanvasRenderingContext2D;
const hash = (a: number, b: number) => {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const ease = (v: number) => clamp(v) ** 2 * (3 - 2 * clamp(v));

/** When each footstep lands (on the booms of the music), in seconds, and how hard. */
const BOOMS = [0.79, 1.57, 2.34, 3.11, 3.86, 4.61, 5.36, 6.09, 6.82, 7.54, 8.26, 8.96, 9.66, 10.36, 11.05, 11.73, 12.4, 13.07, 13.74, 14.4, 15.05, 15.69, 16.34, 16.97, 17.6, 18.23, 18.85, 19.46, 20.07, 20.68, 21.28, 21.87, 22.46, 23.05];
const STEPS: [number, number][] = BOOMS.map((at) => [at, 0.08 + 0.92 * (at / 23.1) ** 1.5]);
const BIRDS_GO = 9.5;
const WALK_IN = 15.5;
const TURN = 22.4;
const ROAR = 23.7;
const TITLE = 27.6;
const END = 30.2;

/** The T-rex from the front, its chin near (0, 0), about 200 wide. `open` is 0 to 1. */
function drawFace(g: G, open: number, t: number): void {
  const hide = fillOf(g, 'leather', 0, 0, 46, '#58703f');
  const dark = fillOf(g, 'leather', 0, 0, 46, '#2f3d24');
  const drop = open * 74;
  // Neck and shoulders behind the head.
  solid(g, outline([[-150, 170], [-118, 20], [-74, -92], [0, -128], [74, -92], [118, 20], [150, 170], [0, 210]]), dark, 34);
  // Lower jaw.
  const jaw = outline([[-60, -36], [-62, 4 + drop], [-38, 38 + drop], [0, 48 + drop], [38, 38 + drop], [62, 4 + drop], [60, -36], [0, -30]]);
  solid(g, jaw, hide, 14);
  if (open > 0.05) {
    const mouth = outline([[-52, -40], [-52, drop * 0.8 - 4], [-30, 20 + drop * 0.86], [0, 28 + drop * 0.88], [30, 20 + drop * 0.86], [52, drop * 0.8 - 4], [52, -40], [0, -52]]);
    g.fillStyle = '#2a0808';
    g.fill(mouth);
    g.save();
    g.clip(mouth);
    puff(g, 0, drop * 0.4, 62, '#a83a34', 0.8);
    puff(g, 0, -18, 46, '#0a0202', 1);
    solid(g, outline([[-28, 34 + drop], [-24, drop * 0.45], [-8, drop * 0.26], [8, drop * 0.26], [24, drop * 0.45], [28, 34 + drop]]), '#b4504e', 10, 0.35);
    g.restore();
    for (let i = 0; i < 11; i++) {
      const u = i / 10 - 0.5;
      const x = u * 88;
      const y = 24 + drop * 0.86 - Math.abs(u) ** 2 * 92;
      solid(g, outline([[x - 5.4, y + 6], [x - 1.4, y - 14 - (i % 2) * 6], [x + 1.4, y - 14 - (i % 2) * 6], [x + 5.4, y + 6]]), '#e9dcbc', 3, 0.3);
    }
    // Ropes of spit.
    g.strokeStyle = 'rgba(235,240,230,0.5)';
    g.lineWidth = 1.2;
    for (const x of [-34, -12, 20, 39]) {
      g.beginPath();
      g.moveTo(x, -30);
      g.quadraticCurveTo(x + Math.sin(t * 22 + x) * 4, drop * 0.4, x * 0.9, drop * 0.86);
      g.stroke();
    }
  }
  // Skull: broad cheeks, heavy brows, narrow snout.
  const skull = outline([[-62, -22], [-82, -62], [-80, -112], [-52, -142], [-20, -150], [20, -150], [52, -142], [80, -112], [82, -62], [62, -22], [32, -30], [0, -26], [-32, -30]]);
  solid(g, skull, hide, 20);
  g.save();
  g.clip(skull);
  puff(g, -62, -50, 40, '#0a0c04', 0.5);
  puff(g, 62, -50, 40, '#0a0c04', 0.55);
  puff(g, 0, -118, 44, '#e6e0a8', 0.22);
  for (let i = 0; i < 130; i++) {
    const x = (hash(i, 1) - 0.5) * 160;
    const y = -24 - hash(i, 2) * 124;
    g.fillStyle = i % 2 ? 'rgba(10,12,4,0.3)' : 'rgba(240,240,200,0.12)';
    g.beginPath();
    g.ellipse(x, y, 2 + hash(i, 3) * 3, 1.4 + hash(i, 4) * 2, hash(i, 5) * 3, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
  solid(g, outline([[-42, -30], [-46, -74], [-30, -112], [0, -122], [30, -112], [46, -74], [42, -30], [0, -20]]), hide, 14, 0.2);
  // Wrinkles across the snout when it roars.
  g.strokeStyle = 'rgba(8,8,2,0.45)';
  g.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    g.beginPath();
    g.moveTo(-28 + i * 2, -84 - i * 9);
    g.quadraticCurveTo(0, -84 - i * 9 - 8 * open - 2, 28 - i * 2, -84 - i * 9);
    g.stroke();
  }
  for (const s of [-1, 1]) {
    g.fillStyle = '#0c0a06';
    g.beginPath();
    g.ellipse(s * 15, -50, 6, 8.5, s * 0.5, 0, Math.PI * 2);
    g.fill();
    glow(g, s * 55, -104, 24, '#ffb020', 0.55);
    eyeball(g, s * 55, -104, 11, '#f0a818', true);
    solid(g, outline([[s * 26, -110], [s * 50, -128], [s * 78, -120], [s * 74, -110], [s * 52, -112]]), dark, 6, 0.2);
  }
  for (let i = 0; i < 10; i++) {
    const u = i / 9 - 0.5;
    const x = u * 92;
    const y = -28 - Math.abs(u) ** 2 * 26;
    const l = (i % 2 ? 19 : 27) * (0.7 + open * 0.3);
    solid(g, outline([[x - 6, y - 7], [x - 1.6, y + l], [x + 1.6, y + l], [x + 6, y - 7]]), '#f1e6c8', 3, 0.35);
  }
}

/** Plays the movie, then calls `done`. A tap (or a key) once it's running skips it. */
export function playIntro(done: () => void, waitForTap = true): void {
  const box = document.createElement('div');
  box.id = 'intro';
  box.innerHTML = `<canvas></canvas><div class="logoSlam" hidden>${LOGO_PIC}</div><p class="tap">Tap to start</p>`;
  document.body.append(box);
  const cv = box.querySelector('canvas')!;
  const g = cv.getContext('2d')!;
  const slam = box.querySelector<HTMLElement>('.logoSlam')!;
  const tap = box.querySelector<HTMLElement>('.tap')!;
  let t = 0;
  let live = 0; // keeps the calm jungle moving before the tap
  let rolling = false;
  let last = performance.now();
  let over = false;
  const showHint = () => (tap.textContent = rolling ? 'Tap to skip' : 'Tap to start');
  showHint();

  const finishUp = () => {
    if (over) return;
    over = true;
    if (t < END) stopMusic(); // skipped
    removeEventListener('keydown', key, true);
    box.classList.add('gone');
    setTimeout(() => box.remove(), 450);
    done();
  };
  let music = false;
  const begin = () => {
    rolling = true;
    showHint();
    void playMusic().then((ok) => {
      music = ok;
      if (over) stopMusic();
    });
  };
  const press = () => {
    unlockAudio();
    if (rolling) return finishUp();
    begin();
  };
  const key = (e: KeyboardEvent) => {
    e.stopPropagation();
    if (!e.repeat) press();
  };
  box.addEventListener('pointerup', press);
  addEventListener('keydown', key, true);

  const cues: [number, () => void][] = [
    [0.4, sfx.chirp],
    [1.5, sfx.chirp],
    ...STEPS.map(([at, hard]): [number, () => void] => [at, () => music || sfx.step(hard)]),
    [BIRDS_GO + 0.1, sfx.flap],
    [ROAR, () => music || sfx.bigRoar()],
    [ROAR + 0.5, () => music || sfx.bigRoar()],
    [TITLE, sfx.boom],
  ];
  let cue = 0;

  const draw = () => {
    const dpr = Math.min(2, devicePixelRatio || 1);
    const w = innerWidth;
    const h = innerHeight;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    let jolt = 0;
    for (const [at, hard] of STEPS) if (t >= at) jolt = Math.max(jolt, hard * Math.exp(-(t - at) * 5));
    if (t > ROAR) jolt = Math.max(jolt, 1.2 * (1 - ease((t - ROAR - 3) / 0.9)));
    if (t > TITLE) jolt = Math.max(jolt, 1.3 * Math.exp(-(t - TITLE) * 5));
    const u = Math.min(w / 640, h / 360) * 1.02;
    const land = h * 0.72;
    g.save();
    g.translate(Math.sin(live * 71) * jolt * 11, Math.cos(live * 93) * jolt * 9);

    const sky = g.createLinearGradient(0, 0, 0, land);
    sky.addColorStop(0, '#5f8193');
    sky.addColorStop(0.6, '#c2b896');
    sky.addColorStop(1, '#f0d59a');
    g.fillStyle = sky;
    g.fillRect(-20, -20, w + 40, h + 40);
    glow(g, w * 0.24, land * 0.42, 220 * u, '#ffe0a0', 0.8);
    glow(g, w * 0.24, land * 0.42, 46 * u, '#fffbe8', 1);
    clouds(g, w, land * 0.7, live * 5, '#fff0d8', '#a3a09a', 0.4, 3);
    mountains(g, w + 40, land, 120 * u, 40, 4, 0, 0.5, '#d9c9a0', '#66705a');
    for (let i = 0; i < 16; i++) tree(g, (i / 15) * (w + 80) - 40, land + 4, (90 + hash(i, 1) * 50) * u, i, hash(i, 2) < 0.4 ? 'palm' : 'broad', 0.5, '#cdbf95');
    for (let i = 0; i < 6; i++) puff(g, ((i / 5) * 1.2 - 0.1) * w, land - 12 * u, 120 * u, '#f0dcb0', 0.35);

    // Ground.
    g.fillStyle = fillOf(g, 'grass', 0, land, 110 * u, '#9db56a');
    g.fillRect(-20, land - 4 * u, w + 40, h - land + 40);
    const shade = g.createLinearGradient(0, land, 0, h);
    shade.addColorStop(0, 'rgba(255,220,150,0.25)');
    shade.addColorStop(1, 'rgba(10,14,4,0.6)');
    g.fillStyle = shade;
    g.fillRect(-20, land - 4 * u, w + 40, h - land + 40);

    // The T-rex pushes out between the trees, then swings round to face you.
    const swing = ease((t - TURN) / 0.5);
    if (t > WALK_IN && swing < 1) {
      const k = clamp((t - WALK_IN) / (TURN - WALK_IN));
      const x = w * (1.18 - 0.62 * k);
      const s = (3 + swing * 3.5) * u;
      g.save();
      g.globalAlpha = 1 - swing;
      shadow(g, x, land + 30 * u, 200 * u, 22 * u, 0.7);
      g.translate(x, land + 32 * u + swing * 260 * u);
      g.scale(-s, s);
      drawDino(g, MORPH_LOOKS[0], { walk: t < TURN ? (t - WALK_IN) * 0.33 + 0.01 : 0, mouth: 0.15, flash: false, life: live, detail: true });
      g.restore();
    }
    // Trees at the sides shake as it comes past.
    const side = (i: number, x: number, tall: number, kind: 'palm' | 'broad') => {
      g.save();
      g.translate(x, land + (18 + i * 5) * u);
      g.rotate(Math.sin(live * 1.1 + i) * 0.012 + Math.sin(live * 26 + i) * 0.05 * jolt + (i > 2 ? ease((t - WALK_IN) / 1.6) * 0.16 : 0));
      tree(g, 0, 0, tall * u, i + 3, kind, 0.05);
      g.restore();
    };
    side(0, w * 0.02, 250, 'broad');
    side(1, w * 0.15, 200, 'palm');
    side(3, w * 0.86, 230, 'palm');
    side(4, w * 1.0, 290, 'broad');

    // Birds sit about, then scatter.
    for (let i = 0; i < 11; i++) {
      const go = clamp((t - BIRDS_GO - hash(i, 3) * 0.35) / 2.6);
      const x = w * (0.28 + hash(i, 1) * 0.4) + go * (hash(i, 4) - 0.65) * w * 1.1;
      const y = land + (10 + hash(i, 2) * 26) * u - go ** 0.8 * land * (1 + hash(i, 5) * 0.5);
      if (go >= 1) continue;
      const flap = go > 0 ? Math.sin(live * 34 + i) : 0;
      const s = (1 - go * 0.4) * u;
      g.save();
      g.translate(x, y - (go ? 0 : Math.max(0, Math.sin(live * 5 + i * 2)) * 2 * u));
      g.scale(hash(i, 6) < 0.5 ? -s : s, s);
      if (!go) shadow(g, 0, 6, 9, 2.5, 0.5);
      solid(g, outline([[-9, 1], [-3, -4], [4, -5], [8, -8], [11, -5], [6, 1], [0, 4]]), '#3a332c', 2);
      if (go) solid(g, outline([[-4, -2], [-8, -2 - flap * 15], [1, -4 - flap * 19], [4, -2]]), '#57493c', 2);
      g.restore();
    }

    // A puddle up front: every step sends rings across it.
    const px = w * 0.4;
    const py = land + (h - land) * 0.62;
    g.save();
    g.translate(px, py);
    g.scale(u, u);
    solid(g, outline([[-150, 2], [-104, -22], [-20, -30], [82, -24], [148, -4], [112, 20], [10, 30], [-96, 22]]), fillOf(g, 'mud', 0, 0, 90, '#6e5a3c'), 5);
    const pool = outline([[-134, 1], [-92, -17], [-18, -24], [74, -19], [130, -4], [98, 15], [8, 23], [-86, 17]]);
    const wet = g.createLinearGradient(0, -24, 0, 24);
    wet.addColorStop(0, '#e2cf9c');
    wet.addColorStop(1, '#54707a');
    g.fillStyle = wet;
    g.fill(pool);
    g.save();
    g.clip(pool);
    puff(g, 70, -14, 60, '#26361c', 0.6);
    puff(g, -92, -10, 50, '#26361c', 0.5);
    for (const [at, hard] of STEPS) {
      const age = t - at;
      if (age < 0 || age > 1.6) continue;
      for (let r = 0; r < 4; r++) {
        const k = age * 90 - r * 13;
        if (k <= 0) continue;
        g.strokeStyle = `rgba(255,250,230,${(1 - age / 1.6) * Math.min(1, hard + 0.25)})`;
        g.lineWidth = 2.2;
        g.beginPath();
        g.ellipse(0, 0, k, k * 0.24, 0, 0, Math.PI * 2);
        g.stroke();
      }
    }
    g.restore();
    g.restore();

    // Leaves shaken loose.
    if (t > STEPS[1][0])
      for (let i = 0; i < 90; i++) {
        const born = STEPS[1][0] + hash(i, 1) * 19;
        const a = (t - born) / 2.6;
        if (a < 0 || a > 1) continue;
        g.save();
        g.translate((hash(i, 2) + Math.sin(live * 2 + i) * 0.02) * w, a * land * 1.15);
        g.rotate(live * 3 + i);
        g.fillStyle = i % 3 ? '#6f8434' : '#a8862e';
        g.beginPath();
        g.ellipse(0, 0, 6 * u, 2.4 * u, 0, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }

    // Face to face.
    if (swing > 0) {
      const open = ease((t - ROAR + 0.12) / 0.3) * (1 - ease((t - ROAR - 3.2) / 0.5) * 0.5);
      const s = (0.9 + swing * 0.55 + ease((t - ROAR) / 3) * 0.75) * u;
      g.fillStyle = `rgba(12,10,4,${0.35 * swing})`;
      g.fillRect(-20, -20, w + 40, h + 40);
      g.save();
      g.globalAlpha = swing;
      g.translate(w / 2 + Math.sin(live * 47) * 5 * open * u, h * 0.6);
      g.scale(s, s);
      drawFace(g, open, live);
      g.restore();
      if (open > 0.3) {
        // Hot breath and spit fly past you.
        for (let i = 0; i < 26; i++) {
          const k = (live * 1.5 + hash(i, 1)) % 1;
          const a = hash(i, 2) * Math.PI * 2;
          const r = k * k * Math.max(w, h) * 0.75;
          const y = h * 0.62 + Math.sin(a) * r;
          if (i % 2) puff(g, w / 2 + Math.cos(a) * r, y, (20 + k * 90) * u, '#efe6cf', 0.24 * (1 - k) * open);
          else {
            g.fillStyle = `rgba(240,245,235,${0.7 * (1 - k)})`;
            g.beginPath();
            g.ellipse(w / 2 + Math.cos(a) * r, y, (2 + k * 5) * u, (1.5 + k * 3) * u, a, 0, Math.PI * 2);
            g.fill();
          }
        }
      }
    } else {
      // Tall grass right in front of the camera.
      g.lineCap = 'round';
      for (let i = 0; i < 90; i++) {
        const x = (i / 89) * w;
        const edge = Math.abs(i / 89 - 0.5) * 2;
        const tall = (24 + hash(i, 1) * 40 + edge ** 3 * 120) * u;
        const lean = Math.sin(live * 1.4 + i * 0.3) * 6 * u + Math.sin(live * 40 + i) * 5 * jolt * u;
        g.fillStyle = blend('#1c2a10', '#5d7430', hash(i, 2) * 0.7);
        g.fill(tube([[x, h + 6], [x + lean * 0.4, h - tall * 0.6], [x + lean + (hash(i, 3) - 0.5) * 16 * u, h - tall]], [6 * u, 4 * u, 0.6]));
      }
    }
    g.restore();
    finish(g, w, h, 'rgba(255,214,150,0.2)', 0.5);
    if (t > TITLE) {
      const flash = Math.exp(-(t - TITLE) * 6);
      g.fillStyle = `rgba(255,248,225,${flash})`;
      g.fillRect(0, 0, w, h);
    }
  };

  const frame = (now: number) => {
    if (over) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    live += dt;
    if (rolling) t += dt;
    // a slow phone draws fewer frames, so catch the picture up with the music's booms
    const heard = music ? musicTime() : null;
    if (heard !== null && heard - t > 0.12) t = heard;
    while (cue < cues.length && t >= cues[cue][0]) cues[cue++][1]();
    if (t >= TITLE) slam.hidden = false;
    if (t >= END) return finishUp();
    draw();
    requestAnimationFrame(frame);
  };
  cues.sort((a, b) => a[0] - b[0]);
  if (new URLSearchParams(location.search).has('debug')) (window as unknown as Record<string, unknown>).__intro = (at: number) => ((rolling = true), (t = at));
  if (!waitForTap) begin();
  requestAnimationFrame(frame);
}

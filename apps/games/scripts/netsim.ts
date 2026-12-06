// Measures how Snatchlings feels for a friend (not the host) over a pretend network, old netcode vs new.
// Runs the real game code (sim.ts) and the real netcode helpers (src/net/smooth.ts) on a virtual clock.
//   npm run netsim
// The guest side here mirrors the guest code in snatchlings/index.ts (old: before the smoothing change).
import { addPlayer, fromSnap, movePlayer, newState, snapshot, step, type Input, type Snap, type State } from '../src/games/snatchlings/sim';
import { botStep } from '../src/games/snatchlings/bots';
import { InputQueue, InputSender, LagLine, Predictor, SnapBuffer, lerp, type LagOpts, type Stamped } from '../src/net/smooth';

const STEP = 1 / 60;
const SECONDS = 40;

/** Deterministic random numbers so every run compares the same thing. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The friend's thumb: walk somewhere for a bit, stop, walk somewhere else. */
function thumb(t: number): { mx: number; my: number } {
  const seg = Math.floor(t / 0.9), phase = t - seg * 0.9;
  if (phase > 0.6) return { mx: 0, my: 0 };
  const dirs = [[1, 0], [0, 1], [-1, 0], [0, -1], [0.7, 0.7], [-0.7, 0.7], [-0.7, -0.7], [0.7, -0.7]];
  const [mx, my] = dirs[seg % dirs.length];
  return { mx, my };
}

interface Result { fix: number; respond: number; ownJerk: number; walkerJerk: number; botJerk: number; freezes: number; behind: number }

function run(mode: 'old' | 'new', net: LagOpts, seed: number): Result {
  const r = rng(seed);
  Math.random = rng(seed + 1); // the game's own randomness
  const up = new LagLine(net, mode === 'old', r), down = new LagLine(net, mode === 'old', r);
  const s: State = newState();
  addPlayer(s, 0, 'Host', '#f00', false);
  addPlayer(s, 1, 'Friend', '#0f0', false);
  addPlayer(s, 100, 'Bot', '#00f', true);
  // a parade already going
  for (let i = 0; i < 600; i++) step(s, STEP);

  type Pkt = { at: number; to: 'host' | 'guest'; msg: any }; // eslint-disable-line @typescript-eslint/no-explicit-any
  const inflight: Pkt[] = [];
  const sendTo = (to: 'host' | 'guest', line: LagLine, nowMs: number, msg: unknown) => {
    const at = line.deliverAt(nowMs);
    if (at !== null) inflight.push({ at, to, msg: JSON.parse(JSON.stringify(msg)) });
  };

  // host
  const q = new InputQueue<Input>({ mx: 0, my: 0, grab: 0, bonk: 0 }, (i) => ({ ...i, mx: 0, my: 0 }));
  let hostInput: Input = { mx: 0, my: 0, grab: 0, bonk: 0 };
  let sendAcc = 0;
  // guest (old)
  let prev: { s: Snap; at: number } | null = null, cur: { s: Snap; at: number } | null = null, lastSent = '';
  // guest (new)
  const snaps = new SnapBuffer<Snap>(), sender = new InputSender<[number, number, number, number]>(), pred = new Predictor();
  let fixSum = 0, fixN = 0;
  let latest: Snap | null = null, ack = 0, fresh = false, me: { x: number; y: number } | null = null, ticks = 0;

  // what the friend sees
  const own: { t: number; x: number; y: number }[] = [], walker: number[] = [], bot: number[] = [];
  let walkerUid = -1, freezes = 0, behindSum = 0, behindN = 0;
  const changes: { t: number; mx: number; my: number }[] = [];
  let lastThumb = '';

  const endMs = SECONDS * 1000;
  let nextHost = 0, nextGuest = 3, nextFrame = 7;
  for (let ms = 0; ms <= endMs; ms++) {
    // deliveries
    for (let i = inflight.length - 1; i >= 0; i--) {
      const p = inflight[i];
      if (p.at > ms) continue;
      inflight.splice(i, 1);
      const m = p.msg;
      if (p.to === 'host') {
        if (m.t === 'in' && mode === 'old') hostInput = { mx: m.mx, my: m.my, grab: 0, bonk: 0 };
        if (m.t === 'in' && mode === 'new') q.receive(m.l.map(([seq, x]: Stamped<number[]>) => [seq, { mx: x[0] / 100, my: x[1] / 100, grab: 0, bonk: 0 }]));
      } else if (m.t === 'snap') {
        if (mode === 'old') { prev = cur; cur = { s: m.s, at: ms }; }
        else if (snaps.push(m.s.t, m.s, ms / 1000)) { latest = m.s; ack = m.ack; fresh = true; }
      }
    }
    const t = ms / 1000;
    const th = thumb(t), key = `${th.mx},${th.my}`;
    if (key !== lastThumb) { lastThumb = key; changes.push({ t, ...th }); }

    // host tick
    if (ms >= nextHost) {
      nextHost += 1000 / 60;
      const friend = s.players.find((p) => p.id === 1)!;
      friend.input = mode === 'old' ? hostInput : q.next();
      for (const p of s.players) if (p.bot) botStep(s, p, STEP);
      step(s, STEP);
      s.events = [];
      sendAcc += STEP;
      const every = mode === 'old' ? 1 / 15 : 1 / 20;
      if (sendAcc >= every - 1e-9) {
        sendAcc = 0;
        const snap = snapshot(s);
        sendTo('guest', down, ms, { t: 'snap', s: snap, you: 1, ack: q.ack });
      }
    }

    // guest input / prediction tick
    if (ms >= nextGuest) {
      if (mode === 'old') {
        nextGuest += 1000 / 30;
        const msg = { t: 'in', mx: th.mx, my: th.my };
        const k = JSON.stringify(msg);
        if (k !== lastSent) { sendTo('host', up, ms, msg); lastSent = k; }
      } else {
        nextGuest += 1000 / 60;
        if (latest) {
          const gs = fromSnap(latest);
          const p = gs.players.find((x) => x.id === 1)!;
          if (!me) me = { x: p.x, y: p.y };
          if (fresh) { fresh = false; const bx = me.x, by = me.y; me = pred.reconcile(ack, p.x, p.y, me.x, me.y); fixSum += Math.hypot(me.x - bx, me.y - by); fixN++; }
          const seq = sender.push([Math.round(th.mx * 100), Math.round(th.my * 100), 0, 0]);
          p.x = me.x; p.y = me.y;
          p.input = { mx: Math.round(th.mx * 100) / 100, my: Math.round(th.my * 100) / 100, grab: 0, bonk: 0 };
          movePlayer(gs, p, STEP);
          me = { x: p.x, y: p.y };
          pred.record(seq, p.x, p.y);
          if (++ticks % 2 === 0) sendTo('host', up, ms, { t: 'in', l: sender.packet() });
        }
      }
    }

    // guest frame
    if (ms >= nextFrame) {
      nextFrame += 1000 / 60;
      let view: State | null = null;
      if (mode === 'old' && cur) {
        view = fromSnap(cur.s);
        if (prev) {
          const span = Math.max(16, cur.at - prev.at);
          const a = Math.min(1, (ms - cur.at) / span);
          const old = new Map(prev.s.pl.map((p) => [p[0], p]));
          for (const p of view.players) { const o = old.get(p.id); if (o) { p.x = o[3] + (p.x - o[3]) * a; p.y = o[4] + (p.y - o[4]) * a; } }
          const oldW = new Map(prev.s.pa.map((w) => [w[0], w[2]]));
          for (const w of view.parade) { const ox = oldW.get(w.uid); if (ox !== undefined) w.x = ox + (w.x - ox) * a; }
        }
        const shownT = prev ? prev.s.t + (cur.s.t - prev.s.t) * Math.min(1, (ms - cur.at) / Math.max(16, cur.at - prev.at)) : cur.s.t;
        behindSum += s.t - shownT; behindN++;
      } else if (mode === 'new' && latest) {
        const smp = snaps.sample(ms / 1000)!;
        pred.ease(1 / 60);
        view = fromSnap(latest);
        const A = new Map(smp.a.pl.map((p) => [p[0], p])), B = new Map(smp.b.pl.map((p) => [p[0], p]));
        for (const p of view.players) {
          if (p.id === 1 && me) { p.x = me.x + pred.ox; p.y = me.y + pred.oy; continue; }
          const a = A.get(p.id), b = B.get(p.id);
          if (a && b) { p.x = lerp(a[3], b[3], smp.f); p.y = lerp(a[4], b[4], smp.f); }
        }
        const oldW = new Map(smp.a.pa.map((w) => [w[0], w[2]]));
        view.parade = smp.b.pa.map(([uid, cid, x]) => { const ox = oldW.get(uid); return { uid, cid, x: ox === undefined ? x : lerp(ox, x, smp.f) }; });
        behindSum += s.t - smp.t; behindN++;
      }
      if (view) {
        const f = view.players.find((p) => p.id === 1)!;
        own.push({ t, x: f.x, y: f.y });
        if (walkerUid < 0 || !view.parade.some((w) => w.uid === walkerUid)) walkerUid = view.parade.find((w) => w.x > 50 && w.x < 400)?.uid ?? -1;
        const w = view.parade.find((x) => x.uid === walkerUid);
        walker.push(w ? w.x : NaN);
        const b = view.players.find((p) => p.id === 100)!;
        bot.push(Math.hypot(b.x, b.y));
      }
    }
  }

  // how long after the thumb starts moving does your own player start moving on screen
  const delays: number[] = [];
  for (const c of changes) {
    if (!c.mx && !c.my) continue;
    const i0 = own.findIndex((o) => o.t >= c.t);
    if (i0 < 1) continue;
    const base = own[i0 - 1];
    const hit = own.slice(i0).find((o) => (o.x - base.x) * c.mx + (o.y - base.y) * c.my > 3);
    if (hit && hit.t - c.t < 1) delays.push(hit.t - c.t);
  }
  // jerk: how much each frame's movement differs from its neighbours' average (smooth motion scores near 0)
  const jerk = (xs: number[]) => {
    let sum = 0, n = 0;
    for (let i = 5; i < xs.length - 5; i++) {
      const d = xs[i] - xs[i - 1];
      if (!Number.isFinite(d) || Math.abs(d) > 30) continue;
      let avg = 0, k = 0;
      for (let j = i - 5; j <= i + 5; j++) { const e = xs[j] - xs[j - 1]; if (Number.isFinite(e) && Math.abs(e) <= 30) { avg += e; k++; } }
      sum += Math.abs(d - avg / k); n++;
    }
    return n ? sum / n : 0;
  };
  for (let i = 1; i < walker.length; i++) if (walker[i] === walker[i - 1]) freezes++;
  const ownD = own.map((o) => Math.hypot(o.x, o.y));
  return {
    fix: fixN ? fixSum / fixN : 0,
    respond: delays.reduce((a, b) => a + b, 0) / Math.max(1, delays.length) * 1000,
    ownJerk: jerk(ownD), walkerJerk: jerk(walker), botJerk: jerk(bot), freezes: freezes / walker.length * 100, behind: behindSum / Math.max(1, behindN) * 1000,
  };
}

const nets: [string, LagOpts][] = [
  ['Same wifi (10ms, ±10, no loss)', { ms: 10, jitter: 10, loss: 0 }],
  ['Internet (50ms, ±30, 1% loss)', { ms: 50, jitter: 30, loss: 0.01 }],
  ['Phone data (90ms, ±60, 3% loss)', { ms: 90, jitter: 60, loss: 0.03 }],
];
const avg = (xs: Result[]): Result => {
  const o = { fix: 0, respond: 0, ownJerk: 0, walkerJerk: 0, botJerk: 0, freezes: 0, behind: 0 } as Result;
  for (const x of xs) for (const k of Object.keys(o) as (keyof Result)[]) o[k] += x[k] / xs.length;
  return o;
};
const f = (n: number, d = 0) => n.toFixed(d);
console.log('Snatchlings, friend side. Averages of 5 runs of', SECONDS, 'seconds each.\n');
console.log('| Network | Netcode | Your player starts moving after | Your player jerkiness | Bot jerkiness | Parade jerkiness | Parade frozen frames | Others shown behind the host by | Average correction |');
console.log('|---|---|---|---|---|---|---|---|---|');
for (const [name, net] of nets) {
  for (const mode of ['old', 'new'] as const) {
    const res = avg([1, 2, 3, 4, 5].map((seed) => run(mode, net, seed * 97)));
    console.log(`| ${name} | ${mode} | ${f(res.respond)} ms | ${f(res.ownJerk, 2)} px | ${f(res.botJerk, 2)} px | ${f(res.walkerJerk, 2)} px | ${f(res.freezes, 1)}% | ${f(res.behind)} ms | ${mode === 'old' ? 'none (no prediction)' : f(res.fix, 2) + ' px'} |`);
  }
}

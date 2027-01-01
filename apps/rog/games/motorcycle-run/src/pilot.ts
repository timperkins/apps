// A computer rider. It looks a moment ahead, tries a few things to do, and picks the one that goes furthest
// without crashing. scripts/check-maps.mjs uses it to prove every map can be finished.
import { DT, Ride, type Input } from './ride';

interface Plan { go: boolean; brake: boolean; jumpAt: number }
const PLANS: Plan[] = [-1, 0, 0.1, 0.2, 0.3, 0.45, 0.6, 0.8, 1].map((jumpAt) => ({ go: true, brake: false, jumpAt }));
PLANS.push({ go: false, brake: false, jumpAt: -1 }, { go: false, brake: true, jumpAt: -1 }, { go: false, brake: true, jumpAt: 0.1 }, { go: false, brake: false, jumpAt: 0.2 });

export class Pilot {
  private wait = 0;
  private plan = PLANS[0];
  private at = 0;
  /** the furthest it has been, and when; if that's long ago it backs up for a run */
  private far = 0;
  private since = 0;
  private back = 0;
  constructor(private ride: Ride, private ahead = 2, private every = 0.1) {}

  next(): Input {
    const r = this.ride;
    if (r.st.x > this.far + 1 || r.st.mode === 'crash') { this.far = r.st.x; this.since = r.st.t; this.back = 0; }
    if (r.st.t - this.since > 4) { this.since = r.st.t; this.back = 2.6; }
    if (this.back > 0) {
      this.back -= DT;
      if (r.st.mode === 'ground') return { go: false, brake: true, jump: false, flip: 0 };
    }
    if (this.wait <= 0) {
      this.wait = this.every;
      this.choose();
      this.at = 0;
    }
    this.wait -= DT;
    const p = this.plan;
    const jump = p.jumpAt >= 0 && this.at >= p.jumpAt && this.at < p.jumpAt + 0.05;
    this.at += DT;
    return { go: p.go, brake: p.brake, jump, flip: 0, tnt: r.st.tnt > 0 && !r.st.tntHeld };
  }
  private choose() {
    const r = this.ride;
    const keep = r.st;
    const events = r.events;
    const collect = r.collect;
    r.collect = false;
    let best = -Infinity;
    for (const p of PLANS) {
      r.st = { ...keep };
      r.events = [];
      let t = 0;
      // road covered rather than x, because a loop comes back to where it began
      let far = 0;
      while (t < this.ahead && r.st.mode !== 'crash') {
        const first = t < 0.6;
        // with a rocket on, stay level after the first move
        r.step({ go: first ? p.go : r.st.jet < 0 || r.st.vy < 0, brake: first && p.brake, jump: p.jumpAt >= 0 && t >= p.jumpAt && t < p.jumpAt + 0.05, flip: 0, tnt: r.st.tnt > 0 && !r.st.tntHeld });
        t += DT;
        far += (r.st.carry >= 0 || r.st.fuse > 0 ? 20 : r.st.mode === 'ground' ? r.st.v : r.st.vx) * DT;
      }
      const score = (r.st.mode === 'crash' ? t * 100 - 1000 : 0) + far - (p.jumpAt >= 0 ? 0.5 : 0);
      if (score > best) { best = score; this.plan = p; }
    }
    r.st = keep;
    r.events = events;
    r.collect = collect;
  }
}

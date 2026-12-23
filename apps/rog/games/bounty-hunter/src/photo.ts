// Little pictures for the menus, taken of the real 3D things.
import * as THREE from 'three';
import { bossBody, makeHunter } from './cast';
import { Beast, Slug } from './creatures';
import type { Boss, LootId, Slot } from './data';
import { GUNS, PLANETS } from './data';
import { makeGun, makePlanet, mat, add, Rig } from './models';
import { loft } from './shapes';
import { Gem, makeLoot } from './treasure';

export class Photos {
  private shots = new Map<string, string>();
  private queued = false;
  constructor(private renderer: THREE.WebGLRenderer, private env: THREE.Texture, /** Puts the renderer back to its real size. */ private after: () => void) {}

  private take(key: string, back: string, w: number, h: number, build: (s: THREE.Scene, c: THREE.PerspectiveCamera) => void): string {
    const old = this.shots.get(key);
    if (old) return old;
    const s = new THREE.Scene();
    s.background = new THREE.Color(back);
    s.environment = this.env;
    s.environmentIntensity = 0.9;
    const sun = new THREE.DirectionalLight('#fff0d8', 3.2);
    sun.position.set(-2, 3, 4);
    const rim = new THREE.DirectionalLight('#9ac0ff', 2);
    rim.position.set(3, 2, -3);
    s.add(sun, rim, new THREE.HemisphereLight('#c8d4ff', '#6a4a3a', 1));
    const c = new THREE.PerspectiveCamera(30, w / h, 0.1, 100);
    build(s, c);
    const r = this.renderer;
    r.setPixelRatio(1);
    r.setSize(w, h, false);
    r.render(s, c);
    const url = r.domElement.toDataURL('image/jpeg', 0.9);
    if (!this.queued) {
      this.queued = true;
      queueMicrotask(() => {
        this.queued = false;
        this.after();
      });
    }
    this.shots.set(key, url);
    return url;
  }
  loot(id: LootId): string {
    return this.take(`loot-${id}`, '#241a16', 200, 200, (s, c) => {
      if (id === 'gem') {
        const g = new Gem(1);
        for (let i = 0; i < 9; i++) g.update(0.09);
        s.add(g.root);
        c.position.set(0, 0, 2.15);
      } else {
        const m = makeLoot(id);
        m.rotation.set(id === 'pouch' ? 0.35 : 0.1, -0.5, 0);
        if (id === 'trophy') m.position.y = -0.08;
        s.add(m);
        c.position.set(0, 0, id === 'trophy' ? 1.65 : 1.45);
      }
    });
  }
  /** The face on a wanted poster. */
  boss(b: Boss): string {
    return this.take(`boss-${b.body}`, '#c9a673', 300, 260, (s, c) => {
      const o = bossBody(b);
      for (let i = 0; i < 20; i++) o.pose(0.05, 0, 'none');
      s.add(o.root);
      if (o instanceof Slug) {
        c.position.set(1.2, 3.3, 9.6);
        c.lookAt(0, 2.65, 0);
      } else if (o instanceof Beast) {
        c.position.set(3.6, 2.7, 7.2);
        c.lookAt(0, 1.9, 1.3);
      } else {
        const k = (o as Rig).look.scale;
        c.position.set(0.55 * k, 1.72 * k, 2.35 * k);
        c.lookAt(0, 1.5 * k, 0);
      }
    });
  }
  planet(i: number): string {
    return this.take(`planet-${i}`, '#07060c', 200, 200, (s, c) => {
      const t = PLANETS[i].theme;
      const m = makePlanet(1, t.floor, t.wall, t.skyLow, PLANETS[i].moonRing);
      m.rotation.y = i;
      s.add(m);
      c.position.set(0, 0, PLANETS[i].moonRing ? 6.4 : 4.5);
    });
  }
  item(slot: Slot, n: number): string {
    return this.take(`${slot}-${n}`, '#241a16', 260, 200, (s, c) => {
      if (slot === 'armor') {
        const h = makeHunter(n, 0);
        for (let i = 0; i < 20; i++) h.pose(0.05, 0, 'none');
        h.root.rotation.y = 0.45;
        s.add(h.root);
        c.position.set(0, 1.5, 2.3);
        c.lookAt(0, 1.38, 0);
      } else if (slot === 'gun') {
        const g = makeGun(GUNS[n].color, n);
        g.rotation.set(0, Math.PI / 2 + 0.35, 0);
        g.position.x = n > 1 ? -0.2 : -0.12;
        s.add(g);
        if (n === 1) {
          const b = makeGun(GUNS[n].color, n);
          b.rotation.set(0.2, -Math.PI / 2 + 0.35, 0.2);
          b.position.set(0.12, 0.2, -0.15);
          s.add(b);
        }
        c.position.set(0, 0.12, n > 1 ? 2.1 : 1.35);
        c.lookAt(0, 0.03, 0);
      } else if (slot === 'pack') {
        const h = makeHunter(0, 0);
        h.pose(0.05, 0, 'none');
        h.root.rotation.y = Math.PI + 0.35;
        s.add(h.root);
        c.position.set(0, 1.45, 1.7);
        c.lookAt(0, 1.22, 0);
      } else {
        const k = n === 2 ? 5 : 3;
        for (let i = 0; i < k; i++) {
          const g = new THREE.Group();
          add(g, loft([[-0.3, 0.06, 0.06], [0.2, 0.06, 0.06], [0.34, 0.035, 0.035], [0.4, 0.005, 0.005]], 16), mat('#d8dde6', 0.9, 0.2));
          add(g, loft([[0.12, 0.062, 0.062], [0.19, 0.062, 0.062]], 16), mat('#d4203a', 0.6, 0.25));
          for (const a of [0, 1.57, 3.14, 4.71]) add(g, new THREE.BoxGeometry(0.01, 0.14, 0.09), mat('#d4203a', 0.6, 0.3), Math.sin(a) * 0.08, -0.24, Math.cos(a) * 0.08).rotation.y = a;
          g.position.set((i - (k - 1) / 2) * 0.19, (i % 2) * 0.1 - 0.05, 0);
          g.rotation.z = -0.5;
          s.add(g);
        }
        c.position.set(0, 0, 1.9);
      }
    });
  }
}

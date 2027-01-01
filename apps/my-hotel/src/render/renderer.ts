// Draws a hotel each frame: the static world (rebuilt when the layout changes) plus the live
// layer of people, pads, coins, bubbles and progress rings.
import * as THREE from 'three';
import { CLEAN_TIME, LOCAL_P2, MACHINE_STOCK, pads, players, type Hotel, type Pad, type Player } from '../sim/hotel';
import { COIN_PILE, DESK_ZONE, roomGeom } from '../sim/layout';
import { coin, tile } from '../real';
import { Label, UI_FONT, drawBubble, drawRing, drape, release, heap, mat, roundRect, soft, cyl } from './kit';
import { PLAYER_LOOKS, animatePerson, makePerson, turnTowards, type Person } from './people';
import { THEMES, type Theme } from './theme';
import { buildWorld, flow } from './world';

/** A coin with a raised rim. */
const COIN_GEO = new THREE.LatheGeometry([[0, -0.04], [0.23, -0.04], [0.245, -0.05], [0.28, -0.05], [0.29, -0.04], [0.29, 0.04], [0.28, 0.05], [0.245, 0.05], [0.23, 0.036], [0.09, 0.036], [0.08, 0.046], [0, 0.046]].map(([x, y]) => new THREE.Vector2(x, y)), 30);

/** Light from the whole sky, so metal, glass and polished stone have something to reflect. */
function skyLight(renderer: THREE.WebGLRenderer, T: Theme) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d')!;
  const sky = g.createLinearGradient(0, 0, 0, 128);
  sky.addColorStop(0, '#5f93c4');
  sky.addColorStop(0.44, '#dfe9ee');
  sky.addColorStop(0.5, '#f7f0e2');
  sky.addColorStop(0.53, T.hemiGround);
  sky.addColorStop(1, '#5a5046');
  g.fillStyle = sky;
  g.fillRect(0, 0, 256, 128);
  for (const [x, y, r] of [[70, 34, 30], [170, 46, 24], [225, 26, 22], [120, 20, 18]]) {
    const s = g.createRadialGradient(x, y, 0, x, y, r);
    s.addColorStop(0, 'rgba(255,255,255,0.95)');
    s.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = s;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromEquirectangular(tex).texture;
  pm.dispose();
  tex.dispose();
  return env;
}

const CAM_OFFSET = new THREE.Vector3(0, 23, 17.5);

interface PlayerView {
  person: Person;
  ring: THREE.Mesh;
  tag: Label;
}

/** Ring colours under each player, P1..P8. */
const RING_COLORS = ['#ffffff', '#ffb74d', '#81c784', '#f48fb1', '#4fc3f7', '#ffe082', '#80cbc4', '#ff8a65'];

interface GuestView {
  person: Person;
  bubble: Label;
}

interface RoomView {
  group: THREE.Group;
  key: string;
  ring: Label;
}

export class Renderer {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera: THREE.PerspectiveCamera;
  private scene = new THREE.Scene();
  private sun: THREE.DirectionalLight;
  private T: Theme;
  private world: THREE.Group | null = null;
  private worldVersion = -1;
  private live = new THREE.Group();
  private playerViews: PlayerView[] = [];
  private guests = new Map<number, GuestView>();
  private staff = new Map<string, Person>();
  private rooms = new Map<number, RoomView>();
  private padViews = new Map<string, { mesh: THREE.Mesh; canvas: HTMLCanvasElement; tex: THREE.CanvasTexture; key: string }>();
  private machines = new Map<number, Label>();
  private pile = new THREE.Group();
  private pileCount = -1;
  private deskRing = new Label(256, 256, 1.3);
  private camTarget = new THREE.Vector3();
  private time = 0;
  private zoom = 1;
  private pace = 1 / 60;
  private sinceChange = 0;
  /**
   * Which player the camera follows: 'all' frames everyone on this screen (the host and player 2
   * on the same keyboard), or a player's id ('host' for the host's player) when each device has its own.
   */
  follow: string = 'all';

  constructor(canvas: HTMLCanvasElement, h: Hotel) {
    this.T = THEMES[h.map];
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene.background = new THREE.Color(this.T.bg);
    this.scene.fog = new THREE.Fog(this.T.bg, 45, 90);
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.5, 200);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.scene.environment = skyLight(this.renderer, this.T);
    this.scene.environmentIntensity = 0.5;
    this.scene.add(new THREE.HemisphereLight(this.T.hemiSky, this.T.hemiGround, 0.75));
    this.sun = new THREE.DirectionalLight(this.T.sun, 3.1);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 80 });
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 3;
    this.scene.add(this.sun, this.sun.target, this.live);

    this.live.add(this.pile, this.deskRing.sprite);
    this.deskRing.sprite.position.set((DESK_ZONE.x0 + DESK_ZONE.x1) / 2, 3.4, (DESK_ZONE.z0 + DESK_ZONE.z1) / 2);

    this.camTarget.set(h.player.pos.x, 0, h.player.pos.z);
  }

  private playerView(slot: number): PlayerView {
    let v = this.playerViews[slot];
    if (v) return v;
    const person = makePerson(PLAYER_LOOKS[slot % PLAYER_LOOKS.length], 1.15);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.62, 0.7, 60),
      new THREE.MeshBasicMaterial({ color: RING_COLORS[slot % RING_COLORS.length], transparent: true, opacity: 0.75, toneMapped: false }),
    );
    ring.rotation.x = -Math.PI / 2;
    const tag = new Label(256, 128, 0.6);
    const color = PLAYER_LOOKS[slot % PLAYER_LOOKS.length].outfit;
    tag.draw(`p${slot}`, (c, w, hh) => {
      c.fillStyle = color;
      roundRect(c, 64, 14, w - 128, hh - 28, 40);
      c.fill();
      c.fillStyle = '#fff';
      c.font = `bold 64px ${UI_FONT}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(`P${slot + 1}`, w / 2, hh / 2 + 3);
    });
    this.live.add(person.root, ring, tag.sprite);
    v = { person, ring, tag };
    this.playerViews[slot] = v;
    return v;
  }

  resize(w: number, h: number) {
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // keep about the same amount of hotel in view on narrow screens
    this.camera.fov = w / h < 1 ? 55 : 38;
    this.camera.updateProjectionMatrix();
  }

  /** Draw at a lower resolution on devices that can't keep up, so the game stays smooth. */
  private keepUp(dt: number) {
    if (dt <= 0 || dt > 0.2) return;
    this.pace += (dt - this.pace) * 0.05;
    if (++this.sinceChange < 90 || this.pace < 1 / 38) return;
    const now = this.renderer.getPixelRatio();
    if (now <= 1) return;
    this.renderer.setPixelRatio(Math.max(1, now * 0.8));
    this.sinceChange = 0;
  }

  render(h: Hotel, dt: number) {
    this.time += dt;
    this.keepUp(dt);
    if (h.layoutVersion !== this.worldVersion) {
      if (this.world) disposeGroup(this.world, this.scene);
      this.world = buildWorld(h, this.T);
      this.scene.add(this.world);
      this.worldVersion = h.layoutVersion;
    }
    this.updatePlayer(h);
    this.updateGuests(h);
    this.updateStaff(h);
    this.updateRooms(h);
    this.updatePads(h);
    this.updateMachines(h);
    this.updatePile(h);
    this.updateDesk(h);

    // follow the player, or the middle of both players, pulling back when they're far apart
    // on two devices each screen follows its own player
    const followed = h.others?.find((o) => o.id === this.follow);
    const p = followed ? followed.pos : h.player.pos;
    const q = this.follow === 'all' ? (h.others?.find((o) => o.id === LOCAL_P2)?.pos ?? p) : p;
    const mid = new THREE.Vector3((p.x + q.x) / 2, 0, (p.z + q.z) / 2);
    const apart = Math.hypot(p.x - q.x, (p.z - q.z) * 1.5);
    const zoom = Math.min(2.2, Math.max(1, 1 + (apart - 10) / 22));
    this.zoom += (zoom - this.zoom) * (1 - Math.exp(-dt * 3));
    this.camTarget.lerp(mid, 1 - Math.exp(-dt * 6));
    this.camera.position.copy(this.camTarget).addScaledVector(CAM_OFFSET, this.zoom);
    const fog = this.scene.fog as THREE.Fog;
    fog.near = 45 * this.zoom;
    fog.far = 90 * this.zoom;
    const reach = Math.round(26 * this.zoom);
    const sc = this.sun.shadow.camera;
    if (sc.right !== reach) {
      Object.assign(sc, { left: -reach, right: reach, top: reach, bottom: -reach, far: 80 * this.zoom });
      sc.updateProjectionMatrix();
    }
    this.camera.lookAt(this.camTarget.x, 0, this.camTarget.z - 1.5);
    this.sun.position.set(this.camTarget.x - 12 * this.zoom, 26 * this.zoom, this.camTarget.z + 10 * this.zoom);
    this.sun.target.position.set(this.camTarget.x, 0, this.camTarget.z);

    flow(this.time);
    this.renderer.render(this.scene, this.camera);
  }

  /** Screen position (CSS pixels) of a world point, for HTML pop-ups. */
  project(x: number, y: number, z: number) {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    const el = this.renderer.domElement;
    return { x: ((v.x + 1) / 2) * el.clientWidth, y: ((1 - v.y) / 2) * el.clientHeight };
  }

  dispose() {
    this.renderer.dispose();
  }

  // ---------- live layer ----------

  private updatePlayer(h: Hotel) {
    const all = players(h);
    const tagged = all.length > 1;
    const shown = new Set<number>();
    all.forEach((p: Player, i) => {
      const slot = i === 0 ? 0 : (p.slot ?? i);
      shown.add(slot);
      const v = this.playerView(slot);
      const r = v.person.root;
      r.visible = v.ring.visible = true;
      r.position.set(p.pos.x, 0, p.pos.z);
      if (p.moving) turnTowards(r, p.heading, 0.3);
      animatePerson(v.person, p.moving, this.time + slot * 0.5);
      v.ring.position.set(p.pos.x, 0.04, p.pos.z);
      v.tag.sprite.visible = tagged;
      v.tag.sprite.position.set(p.pos.x, 3.3, p.pos.z);
    });
    this.playerViews.forEach((v, slot) => {
      if (shown.has(slot)) return;
      v.person.root.visible = v.ring.visible = v.tag.sprite.visible = false;
    });
  }

  private updateGuests(h: Hotel) {
    const seen = new Set<number>();
    for (const g of h.guests) {
      seen.add(g.id);
      let v = this.guests.get(g.id);
      if (!v) {
        const person = g.vip
          ? makePerson({ ...g.look, hat: 'manager', hatColor: '#212121', bowTie: '#e53935' }, 1.1)
          : makePerson({ ...g.look, hatColor: g.look.outfit === '#264653' ? '#e76f51' : '#264653' });
        const bubble = new Label(256, 256, 1.4);
        this.live.add(person.root, bubble.sprite);
        v = { person, bubble };
        this.guests.set(g.id, v);
      }
      const sleeping = g.state === 'sleeping';
      v.person.root.visible = !sleeping;
      v.person.root.position.set(g.pos.x, 0, g.pos.z);
      turnTowards(v.person.root, g.heading, 0.25);
      animatePerson(v.person, g.path.length > 0, this.time + g.id);

      const waiting = g.state === 'queued' || g.state === 'arriving';
      const thirsty = g.state === 'toSoda';
      const vip = g.state === 'vip';
      v.bubble.sprite.visible = waiting || thirsty || vip;
      if (waiting || thirsty || vip) {
        const icon = vip ? '👑' : thirsty ? '🥤' : g.waited > 35 ? '😴' : g.waited > 15 ? '⌛' : '🛏️';
        v.bubble.draw(icon, (c) => drawBubble(c, icon, null, ''));
        v.bubble.sprite.position.set(g.pos.x, 3.0, g.pos.z);
      }
    }
    for (const [id, v] of this.guests) {
      if (seen.has(id)) continue;
      this.live.remove(v.person.root, v.bubble.sprite);
      release(v.person.root);
      v.bubble.dispose();
      this.guests.delete(id);
    }
  }

  private updateStaff(h: Hotel) {
    for (const s of h.staff) {
      let p = this.staff.get(s.id);
      if (!p) {
        p =
          s.role === 'receptionist'
            ? makePerson({ outfit: this.T.accent, skin: '#c98c62', hat: 'bellhop', hatColor: this.T.trim, bowTie: '#ffffff' })
            : s.role === 'restocker'
              ? makePerson({ outfit: '#e53935', skin: '#8d5524', hat: 'cap', hatColor: '#ffffff', bag: '#ffca28' }, 0.95)
              : makePerson({ outfit: '#4fc3f7', skin: '#f1c9a5', hat: 'beanie', hatColor: '#0288d1', mop: true }, 0.95);
        this.live.add(p.root);
        this.staff.set(s.id, p);
      }
      p.root.position.set(s.pos.x, 0, s.pos.z);
      const facing = s.path.length ? s.heading : s.role === 'receptionist' ? Math.PI / 2 : s.heading;
      turnTowards(p.root, facing, 0.25);
      animatePerson(p, s.path.length > 0, this.time * 0.9);
    }
  }

  private updateRooms(h: Hotel) {
    for (const r of h.rooms) {
      if (!r.built) continue;
      let v = this.rooms.get(r.id);
      if (!v) {
        const ring = new Label(256, 256, 1.3);
        v = { group: new THREE.Group(), key: '', ring };
        this.live.add(v.group, ring.sprite);
        this.rooms.set(r.id, v);
      }
      const g = roomGeom(r.i, r.j, r.side);
      const guest = r.guestId !== null ? h.guests.find((x) => x.id === r.guestId) : undefined;
      const asleep = guest?.state === 'sleeping';
      const key = `${r.state}:${asleep ? guest!.id : ''}`;
      if (v.key !== key) {
        v.key = key;
        release(v.group);
        v.group.clear();
        const blanket = this.T.blankets[r.id % this.T.blankets.length];
        const bx = g.rect.x0 + 2.6, bz = g.rect.z0 + 2.5;
        if (r.state === 'dirty') {
          heap(v.group, 0.95, 0.42, blanket, bx + 0.15, 0.68, bz + 0.4, 0.6);
          heap(v.group, 0.6, 0.3, blanket, bx - 0.75, 0.35, bz + 1.35, 2.2);
          // things left on the floor: a towel, a paper cup, crumpled paper and a can
          const fx = g.rect.x0 + 2.5, fz = g.rect.z0;
          heap(v.group, 0.42, 0.18, '#efe9dd', fx - 1.2, 0.02, fz + 4.3, 1);
          heap(v.group, 0.13, 0.13, '#f7f3e8', fx + 0.9, 0.06, fz + 4.9, 3);
          heap(v.group, 0.1, 0.1, '#f7f3e8', fx + 0.55, 0.05, fz + 5.2, 5);
          const can = cyl(v.group, 0.07, 0.07, 0.22, '#b3231f', fx - 0.3, 0, fz + 5.4, 18, 'gloss');
          can.position.y = 0.075;
          can.rotation.set(Math.PI / 2, 0, 0.7);
          const cup = cyl(v.group, 0.1, 0.07, 0.24, '#f1e6cf', fx - 0.75, 0, fz + 5.1, 18);
          cup.position.y = 0.1;
          cup.rotation.set(Math.PI / 2, 0, -0.9);
        } else {
          drape(v.group, blanket, bx, bz + 0.45, asleep);
          soft(v.group, 1.94, 0.05, 0.36, '#fbf9f4', 'cloth', bx, 0.75, bz - 0.44, 0.02);
        }
        if (asleep && guest) {
          const sleeper = makePerson({ ...guest.look, hat: 'none', bag: null }, 1);
          sleeper.root.rotation.x = -Math.PI / 2;
          sleeper.root.position.set(bx, 0.8, bz + 1.28);
          sleeper.legL.visible = sleeper.legR.visible = false;
          v.group.add(sleeper.root);
          const z = new Label(256, 256, 1.0);
          z.draw('z', (c) => {
            c.fillStyle = '#5e548e';
            c.font = `bold 90px ${UI_FONT}`;
            c.fillText('z', 60, 170);
            c.font = `bold 120px ${UI_FONT}`;
            c.fillText('Z', 130, 110);
          });
          z.sprite.position.set(bx + 0.8, 2.2, bz - 0.4);
          v.group.add(z.sprite);
        }
      }
      // cleaning ring or "needs cleaning" bubble
      v.ring.sprite.position.set(g.rect.x0 + 2.5, 2.9, g.rect.z0 + 3.2);
      v.ring.sprite.visible = r.state === 'dirty';
      if (r.state === 'dirty') {
        if (r.clean > 0) {
          const q = Math.round(r.clean * 30) / 30;
          v.ring.draw(`c${q}`, (c) => drawRing(c, '🧹', q, '#43a047'));
        } else {
          v.ring.draw('dirty', (c) => drawBubble(c, '🧹', null, ''));
        }
      }
    }
    void CLEAN_TIME;
  }

  private updatePads(h: Hotel) {
    const list = pads(h);
    const seen = new Set<string>();
    for (const pad of list) {
      seen.add(pad.id);
      let v = this.padViews.get(pad.id);
      if (!v) {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 256;
        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(pad.size, pad.size), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }));
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.set(pad.x, 0.06, pad.z);
        this.live.add(mesh);
        v = { mesh, canvas, tex, key: '' };
        this.padViews.set(pad.id, v);
      }
      const key = `${pad.label}:${pad.price}:${pad.paid}`;
      if (v.key !== key) {
        v.key = key;
        drawPad(v.canvas, pad, this.T);
        v.tex.needsUpdate = true;
      }
      // gentle pulse so pads read as interactive
      const s = 1 + Math.sin(this.time * 3 + pad.x) * 0.03;
      v.mesh.scale.set(s, s, 1);
    }
    for (const [id, v] of this.padViews) {
      if (seen.has(id)) continue;
      this.live.remove(v.mesh);
      v.tex.dispose();
      this.padViews.delete(id);
    }
  }

  /** Stock count over each soda machine, or a bubble when it needs a refill. */
  private updateMachines(h: Hotel) {
    for (const m of h.vending) {
      let l = this.machines.get(m.id);
      if (!l) {
        l = new Label(256, 256, 1.2);
        l.sprite.position.set(m.cell[0] + 0.5, 3.0, m.cell[1] + 0.5);
        this.live.add(l.sprite);
        this.machines.set(m.id, l);
      }
      const low = m.stock <= MACHINE_STOCK / 2;
      l.sprite.visible = low;
      if (low) {
        const icon = m.stock === 0 ? '📦' : '🥤';
        l.draw(`${m.stock}`, (c) => drawBubble(c, icon, m.stock / MACHINE_STOCK, m.stock === 0 ? '#e53935' : '#ffa000'));
      }
    }
  }

  private updatePile(h: Hotel) {
    const n = Math.min(40, Math.ceil(h.pile / 5));
    if (n === this.pileCount) return;
    this.pileCount = n;
    this.pile.clear();
    for (let k = 0; k < n; k++) {
      const stack = k % 4, level = Math.floor(k / 4);
      const c = new THREE.Mesh(COIN_GEO, mat(level % 2 ? '#d9992f' : '#e6b04a', 'gold'));
      c.rotation.y = k;
      c.position.set(COIN_PILE.x - 0.45 + (stack % 2) * 0.6 + Math.sin(k * 2.3) * 0.03, 0.05 + level * 0.11, COIN_PILE.z - 0.3 + Math.floor(stack / 2) * 0.6);
      c.castShadow = true;
      this.pile.add(c);
    }
  }

  private updateDesk(h: Hotel) {
    const s = this.deskRing.sprite;
    s.visible = h.checkin > 0.02;
    if (s.visible) {
      const q = Math.round(h.checkin * 30) / 30;
      this.deskRing.draw(`k${q}`, (c) => drawRing(c, '🔑', q, this.T.accent));
    }
  }
}

function drawPad(canvas: HTMLCanvasElement, pad: Pad, T: Theme) {
  const g = canvas.getContext('2d')!;
  const w = canvas.width, h = canvas.height;
  g.clearRect(0, 0, w, h);
  const color = pad.kind === 'lot' ? T.accent2 : pad.kind === 'staff' ? '#7e57c2' : pad.kind === 'nice' ? '#b8860b' : pad.kind === 'alarm' ? '#e53935' : T.accent;
  g.save();
  roundRect(g, 6, 6, w - 12, h - 12, 22);
  g.clip();
  g.fillStyle = color;
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'multiply';
  g.globalAlpha = 0.55;
  g.drawImage(tile('cloth'), 0, 0, w, h);
  g.globalAlpha = 1;
  const lit = g.createRadialGradient(w * 0.4, h * 0.3, 20, w / 2, h / 2, w * 0.75);
  lit.addColorStop(0, '#ffffff');
  lit.addColorStop(1, '#8d8580');
  g.fillStyle = lit;
  g.fillRect(0, 0, w, h);
  g.restore();
  // paid portion fills from the bottom
  if (pad.paid > 0) {
    const f = pad.paid / pad.price;
    g.save();
    roundRect(g, 6, 6, w - 12, h - 12, 22);
    g.clip();
    g.fillStyle = 'rgba(255,255,255,0.35)';
    g.fillRect(0, h - 6 - (h - 12) * f, w, (h - 12) * f + 6);
    g.restore();
  }
  // stitching round the edge
  g.strokeStyle = 'rgba(255,250,235,0.9)';
  g.lineWidth = 4;
  g.setLineDash([14, 8]);
  roundRect(g, 20, 20, w - 40, h - 40, 14);
  g.stroke();
  g.setLineDash([]);
  const dark = pad.kind === 'lot';
  g.fillStyle = dark ? '#3b2f2f' : '#ffffff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `bold ${pad.label.length > 9 ? 30 : pad.label.length > 7 ? 36 : 46}px ${UI_FONT}`;
  g.fillText(pad.label, w / 2, 92);
  g.font = `bold 52px ${UI_FONT}`;
  g.fillText(`${(pad.price - pad.paid).toLocaleString('en-US')}`, w / 2 + 22, 170);
  const tw = g.measureText(`${(pad.price - pad.paid).toLocaleString('en-US')}`).width;
  coin(g, w / 2 + 22 - tw / 2 - 30, 168, 22);
}

function disposeGroup(g: THREE.Object3D, parent: THREE.Object3D) {
  parent.remove(g);
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry && !(m.geometry.type === 'BoxGeometry' || m.geometry.type === 'SphereGeometry')) m.geometry.dispose();
    if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
    const material = m.material as THREE.Material | undefined;
    if (material && !Array.isArray(material) && !material.userData.keep && 'map' in material && (material as THREE.MeshBasicMaterial).map) {
      (material as THREE.MeshBasicMaterial).map!.dispose();
      material.dispose();
    }
  });
}

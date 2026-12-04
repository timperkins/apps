import * as THREE from 'three';
import type { Item, Section } from '../model';
import { disposeObject, makeLabel } from './label';
import type { ButtonKind, Theme } from './types';

export interface SectionData {
  section: Section;
  board: Item[];
  completed: Item[];
}

export interface BoardData {
  date: string;
  sections: SectionData[];
}

export interface BoardActions {
  toggle(item: Item): void;
  editItem(item: Item): void;
  addItem(section: Section): void;
  editSection(section: Section): void;
  addSection(): void;
  signOut(): void;
  move(sectionId: string, board: Item[], from: number, to: number): void;
}

type Hit =
  | { kind: 'item'; item: Item; sectionId: string; inCompleted: boolean }
  | { kind: 'sectionTitle'; section: Section }
  | { kind: 'button'; button: ButtonKind; section?: Section };

/** An animated object: its group springs towards a target position. */
class Node {
  group = new THREE.Group();
  /** Holds the content; carries idle motion, tilt and pop so they don't fight the spring. */
  body = new THREE.Group();
  target = new THREE.Vector3();
  velocity = new THREE.Vector3();
  key = '';
  seen = true;
  pop = 0;
  fresh = true;
  constructor(public hit: Hit | null) {
    this.group.add(this.body);
  }
  setContent(key: string, build: () => THREE.Object3D[]) {
    if (key === this.key) return;
    this.key = key;
    for (const child of [...this.body.children]) {
      this.body.remove(child);
      disposeObject(child);
    }
    for (const obj of build()) this.body.add(obj);
    this.group.traverse((o) => (o.userData.node = this));
  }
  dispose() {
    this.group.removeFromParent();
    disposeObject(this.group);
  }
}

const LONG_PRESS_MS = 280;
const MOVE_SLOP = 8;

export class BoardEngine {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private content = new THREE.Group();
  private nodes = new Map<string, Node>();
  private data: BoardData | null = null;
  private expanded = new Set<string>();
  private width = 0;
  private height = 0;
  private safeTop = 0;
  private clock = new THREE.Clock();
  private raf = 0;
  private raycaster = new THREE.Raycaster();
  private pointer: { id: number; x: number; y: number; time: number; scroll: number; moved: boolean; hit: Hit | null } | null = null;
  private pressTimer = 0;
  private drag: { item: Item; sectionId: string; from: number; to: number; offsetY: number; clientY: number } | null = null;
  private slots = new Map<string, { top: number; left: number; w: number; itemH: number; gap: number; count: number }>();

  constructor(
    private host: HTMLElement,
    private spacer: HTMLElement,
    private theme: Theme,
    private actions: BoardActions,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = theme.toneMapping ?? THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    host.appendChild(this.renderer.domElement);
    this.camera = new THREE.PerspectiveCamera(30, 1, 10, 20000);
    this.scene.add(this.content);
    theme.setup(this.scene, this.renderer);
    if (theme.decor) this.scene.add(theme.decor);

    const probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;top:0;height:env(safe-area-inset-top);visibility:hidden;pointer-events:none';
    document.body.appendChild(probe);
    this.safeTop = probe.getBoundingClientRect().height;
    probe.remove();

    window.addEventListener('resize', this.onResize);
    window.addEventListener('pointerdown', this.onDown);
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('pointercancel', this.onCancel);
    document.addEventListener('touchmove', this.onTouchMove, { passive: false });
    document.addEventListener('contextmenu', this.onContextMenu);
    document.addEventListener('visibilitychange', this.onVisibility);
    this.onResize();
    this.loop();
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('pointerdown', this.onDown);
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('pointercancel', this.onCancel);
    document.removeEventListener('touchmove', this.onTouchMove);
    document.removeEventListener('contextmenu', this.onContextMenu);
    document.removeEventListener('visibilitychange', this.onVisibility);
    for (const node of this.nodes.values()) node.dispose();
    disposeObject(this.scene);
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  setData(data: BoardData) {
    this.data = data;
    this.layout();
  }

  // ---- layout -------------------------------------------------------------------------------

  private node(id: string, hit: Hit | null): Node {
    let node = this.nodes.get(id);
    if (!node) {
      node = new Node(hit);
      this.nodes.set(id, node);
      this.content.add(node.group);
    }
    node.hit = hit;
    node.seen = true;
    return node;
  }

  private place(node: Node, x: number, y: number, z: number) {
    node.target.set(x, y, z);
    if (node.fresh) {
      // New objects drop in from slightly above.
      node.group.position.set(x, y + 30, z + 60);
      node.fresh = false;
    }
  }

  private layout() {
    const data = this.data;
    if (!data) return;
    const theme = this.theme;
    const L = { itemH: 50, gap: 8, pad: 12, titleH: 50, sectionGap: 26, ...theme.layout };
    for (const node of this.nodes.values()) node.seen = false;

    const colW = Math.min(this.width - 28, 560);
    const left = -colW / 2;
    let y = -(this.safeTop + 40);

    // Header: today's date and Sign out.
    const header = this.node('header', null);
    const headerH = 44;
    header.setContent(`h|${data.date}|${colW}`, () => [
      makeLabel(data.date, colW - 110, headerH, theme.header),
    ]);
    this.place(header, left + 4, y, 0);
    const signOut = this.node('signout', { kind: 'button', button: 'signOut' });
    signOut.setContent(`so`, () => {
      const btn = theme.button(92, 34, '#888888', 'signOut');
      const label = makeLabel('Sign out', 92, 34, theme.buttonText('#888888', 'signOut'), { align: 'center' });
      label.position.z = 1;
      return [btn, label];
    });
    this.place(signOut, left + colW - 92, y - 5, 0);
    y -= headerH + 18;

    const innerW = colW - L.pad * 2;
    data.sections.forEach((sd, index) => {
      const { section, board, completed } = sd;
      const expanded = this.expanded.has(section.id) && completed.length > 0;
      const listCount = board.length;
      const itemsH = listCount * L.itemH + Math.max(0, listCount - 1) * L.gap;
      const completedH = expanded ? completed.length * (L.itemH + L.gap) : 0;
      const addH = 44;
      const toggleH = 34;
      const h = L.pad + L.titleH + itemsH + (listCount ? L.gap + 6 : 0) + addH + 10 + toggleH + completedH + L.pad;

      const base = this.node(`s:${section.id}`, { kind: 'sectionTitle', section });
      base.setContent(`s|${colW}|${h}|${section.color}|${section.title}`, () => {
        const mesh = theme.section(colW, h, section.color, index);
        const title = makeLabel(section.title, colW - L.pad * 2 - 8, L.titleH, theme.title(section.color));
        title.position.set(L.pad + 4, -L.pad, 2);
        return [mesh, title];
      });
      this.place(base, left, y, 0);
      base.group.userData.tilt = theme.sectionTilt?.(index) ?? 0;
      base.group.userData.index = index;

      let iy = y - L.pad - L.titleH;
      const slotTop = iy;
      this.slots.set(section.id, { top: slotTop, left: left + L.pad, w: innerW, itemH: L.itemH, gap: L.gap, count: listCount });

      // Board items, with room made for an item being dragged.
      const drag = this.drag && this.drag.sectionId === section.id ? this.drag : null;
      const order = board.slice();
      if (drag) {
        const [moved] = order.splice(drag.from, 1);
        order.splice(drag.to, 0, moved);
      }
      order.forEach((item, i) => {
        const node = this.itemNode(item, section, innerW, L.itemH, false);
        node.group.userData.index = i;
        if (!(drag && drag.item.id === item.id)) {
          this.place(node, left + L.pad, slotTop - i * (L.itemH + L.gap), theme.itemZ);
        }
      });
      iy = slotTop - itemsH - (listCount ? L.gap + 6 : 0);

      const add = this.node(`add:${section.id}`, { kind: 'button', button: 'add', section });
      add.setContent(`a|${innerW}|${section.color}`, () => {
        const btn = theme.button(innerW, addH, section.color, 'add');
        const label = makeLabel('+  Add an item', innerW - 28, addH, theme.buttonText(section.color, 'add'));
        label.position.set(16, 0, 1);
        return [btn, label];
      });
      this.place(add, left + L.pad, iy, theme.itemZ * 0.6);
      iy -= addH + 10;

      const toggleW = 170;
      const toggle = this.node(`toggle:${section.id}`, { kind: 'button', button: 'toggle', section });
      const toggleText = expanded ? 'Hide completed' : `Completed (${completed.length})`;
      toggle.setContent(`t|${toggleText}|${section.color}`, () => {
        const btn = theme.button(toggleW, toggleH, section.color, 'toggle');
        const label = makeLabel(toggleText, toggleW, toggleH, theme.buttonText(section.color, 'toggle'), { align: 'center' });
        label.position.z = 1;
        return [btn, label];
      });
      this.place(toggle, -toggleW / 2, iy, theme.itemZ * 0.6);
      iy -= toggleH;

      if (expanded) {
        iy -= L.gap;
        completed.forEach((item, i) => {
          const node = this.itemNode(item, section, innerW, L.itemH, true);
          node.group.userData.index = i;
          this.place(node, left + L.pad, iy - i * (L.itemH + L.gap), theme.itemZ * 0.6);
        });
      }

      y -= h + L.sectionGap;
    });

    const addSection = this.node('addSection', { kind: 'button', button: 'addSection' });
    addSection.setContent(`as|${colW}`, () => {
      const btn = theme.button(colW, 54, '#999999', 'addSection');
      const label = makeLabel('+  Add section', colW, 54, theme.buttonText('#999999', 'addSection'), { align: 'center' });
      label.position.z = 1;
      return [btn, label];
    });
    this.place(addSection, left, y, 0);
    y -= 54 + 40;

    for (const [id, node] of this.nodes) {
      if (!node.seen) {
        node.dispose();
        this.nodes.delete(id);
      }
    }
    this.spacer.style.height = `${Math.ceil(-y)}px`;
  }

  private itemNode(item: Item, section: Section, w: number, h: number, inCompleted: boolean): Node {
    const node = this.node(`i:${item.id}`, { kind: 'item', item, sectionId: section.id, inCompleted });
    const theme = this.theme;
    const before = node.key;
    node.setContent(`i|${item.text}|${item.done}|${w}|${section.color}`, () => {
      const tile = theme.item(w, h, section.color, item.done);
      const check = theme.check(26, section.color, item.done);
      check.position.set(28, -h / 2, 2);
      const label = makeLabel(item.text, w - 70, h, theme.itemText, { strike: item.done, done: item.done });
      label.position.set(54, 0, 2);
      return [tile, check, label];
    });
    if (before && before !== node.key) node.pop = 1;
    return node;
  }

  // ---- frame loop ----------------------------------------------------------------------------

  private onResize = () => {
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.renderer.setSize(this.width, this.height);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    this.layout();
  };

  private onVisibility = () => {
    cancelAnimationFrame(this.raf);
    if (document.visibilityState === 'visible') {
      this.clock.getDelta();
      this.loop();
    }
  };

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const t = this.clock.elapsedTime;

    // Camera: one world unit is one CSS pixel on the z = 0 plane; scrolling moves it down the page.
    const dist = this.height / 2 / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const camY = -window.scrollY - this.height / 2;
    this.camera.position.set(0, camY, dist);
    this.camera.lookAt(0, camY, 0);
    if (this.theme.decor) this.theme.decor.position.y = camY;
    this.theme.tick?.(t, dt, camY);

    if (this.drag) this.autoScroll();

    const { k, damping } = this.theme.spring;
    for (const node of this.nodes.values()) {
      const g = node.group;
      const hit = node.hit;
      const dragging = this.drag && hit?.kind === 'item' && hit.item.id === this.drag.item.id;
      if (dragging) {
        const slot = this.slots.get(this.drag!.sectionId)!;
        const y = -(window.scrollY + this.drag!.clientY) + this.drag!.offsetY;
        const minY = slot.top - (slot.count - 1) * (slot.itemH + slot.gap);
        node.target.set(slot.left, Math.max(minY - 10, Math.min(slot.top + 10, y)), this.theme.itemZ + 40);
        g.position.lerp(node.target, 1 - Math.exp(-dt * 30));
        node.body.rotation.z = THREE.MathUtils.lerp(node.body.rotation.z, -0.03, 0.2);
        node.body.scale.setScalar(THREE.MathUtils.lerp(node.body.scale.x, 1.04, 0.2));
        continue;
      }
      // Damped spring towards the target.
      const acc = node.target.clone().sub(g.position).multiplyScalar(k);
      node.velocity.addScaledVector(acc, dt);
      node.velocity.multiplyScalar(Math.exp(-damping * dt));
      g.position.addScaledVector(node.velocity, dt);

      const idle = this.theme.idle?.(hit?.kind === 'item' ? 'item' : 'section', g.userData.index ?? 0, t) ?? { y: 0, rz: 0 };
      const tilt = (g.userData.tilt as number) ?? 0;
      node.body.rotation.z = THREE.MathUtils.lerp(node.body.rotation.z, tilt + idle.rz, 0.15);
      node.body.position.y = idle.y;
      node.pop = Math.max(0, node.pop - dt * 3);
      const s = 1 + Math.sin(node.pop * Math.PI) * 0.06;
      node.body.scale.setScalar(THREE.MathUtils.lerp(node.body.scale.x, s, 0.4));
    }
    this.renderer.render(this.scene, this.camera);
  };

  private autoScroll() {
    const y = this.drag!.clientY;
    const edge = 90;
    if (y < edge) window.scrollBy(0, -Math.ceil((edge - y) / 6));
    else if (y > this.height - edge) window.scrollBy(0, Math.ceil((y - (this.height - edge)) / 6));
  }

  // ---- input ----------------------------------------------------------------------------------

  private hitAt(clientX: number, clientY: number): Hit | null {
    const ndc = new THREE.Vector2((clientX / this.width) * 2 - 1, -(clientY / this.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.content.children, true);
    for (const h of hits) {
      const node = h.object.userData.node as Node | undefined;
      if (node?.hit) {
        // Inside an item, the left part is the checkbox.
        if (node.hit.kind === 'item') {
          const localX = h.point.x - node.group.position.x;
          return { ...node.hit, ...(localX < 56 ? { check: true } : {}) } as Hit;
        }
        return node.hit;
      }
    }
    return null;
  }

  private onDown = (e: PointerEvent) => {
    if (!e.isPrimary || (e.target as HTMLElement).closest('.sheet-backdrop.open')) return;
    const hit = this.hitAt(e.clientX, e.clientY);
    this.pointer = { id: e.pointerId, x: e.clientX, y: e.clientY, time: performance.now(), scroll: window.scrollY, moved: false, hit };
    clearTimeout(this.pressTimer);
    if (hit?.kind === 'item' && !hit.inCompleted && this.data) {
      const sd = this.data.sections.find((s) => s.section.id === hit.sectionId);
      const from = sd ? sd.board.findIndex((i) => i.id === hit.item.id) : -1;
      if (sd && from >= 0) {
        this.pressTimer = window.setTimeout(() => {
          if (!this.pointer || this.pointer.moved) return;
          const node = this.nodes.get(`i:${hit.item.id}`)!;
          const pointerWorldY = -(window.scrollY + this.pointer.y);
          this.drag = { item: hit.item, sectionId: hit.sectionId, from, to: from, offsetY: node.group.position.y - pointerWorldY, clientY: this.pointer.y };
          navigator.vibrate?.(10);
        }, LONG_PRESS_MS);
      }
    }
  };

  private onMove = (e: PointerEvent) => {
    const p = this.pointer;
    if (!p || e.pointerId !== p.id) return;
    if (this.drag) {
      this.drag.clientY = e.clientY;
      const slot = this.slots.get(this.drag.sectionId)!;
      const y = -(window.scrollY + e.clientY) + this.drag.offsetY;
      const to = Math.round((slot.top - y) / (slot.itemH + slot.gap));
      const clamped = Math.max(0, Math.min(slot.count - 1, to));
      if (clamped !== this.drag.to) {
        this.drag.to = clamped;
        this.layout();
      }
      return;
    }
    if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > MOVE_SLOP) {
      p.moved = true;
      clearTimeout(this.pressTimer);
    }
  };

  private onUp = (e: PointerEvent) => {
    const p = this.pointer;
    if (!p || e.pointerId !== p.id) return;
    clearTimeout(this.pressTimer);
    this.pointer = null;
    if (this.drag) {
      const { sectionId, from, to } = this.drag;
      const sd = this.data?.sections.find((s) => s.section.id === sectionId);
      this.drag = null;
      if (sd && from !== to) this.actions.move(sectionId, sd.board, from, to);
      this.layout();
      return;
    }
    if (p.moved || Math.abs(window.scrollY - p.scroll) > 4) return;
    const hit = p.hit;
    if (!hit) return;
    if (hit.kind === 'item') {
      if ((hit as Hit & { check?: boolean }).check) this.actions.toggle(hit.item);
      else this.actions.editItem(hit.item);
    } else if (hit.kind === 'sectionTitle') {
      this.actions.editSection(hit.section);
    } else if (hit.button === 'add' && hit.section) {
      this.actions.addItem(hit.section);
    } else if (hit.button === 'toggle' && hit.section) {
      if (this.expanded.has(hit.section.id)) this.expanded.delete(hit.section.id);
      else this.expanded.add(hit.section.id);
      this.layout();
    } else if (hit.button === 'addSection') {
      this.actions.addSection();
    } else if (hit.button === 'signOut') {
      this.actions.signOut();
    }
  };

  private onCancel = () => {
    clearTimeout(this.pressTimer);
    this.pointer = null;
    if (this.drag) {
      this.drag = null;
      this.layout();
    }
  };

  private onTouchMove = (e: TouchEvent) => {
    if (this.drag) e.preventDefault();
  };

  private onContextMenu = (e: Event) => {
    if (this.pointer) e.preventDefault();
  };
}

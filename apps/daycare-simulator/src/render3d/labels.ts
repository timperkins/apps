// HTML labels pinned to points in the 3D scene: names, need bubbles, speech, progress rings.
// Elements are pooled by key and only rewritten when their content changes.
import * as THREE from 'three';

export class Labels {
  readonly el: HTMLDivElement;
  private pool = new Map<string, HTMLDivElement>();
  private used = new Set<string>();
  private v = new THREE.Vector3();
  private w = 0;
  private h = 0;

  constructor(parent: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'labels';
    parent.appendChild(this.el);
  }

  begin(w: number, h: number) {
    this.used.clear();
    this.w = w;
    this.h = h;
  }

  put(key: string, pos: THREE.Vector3, camera: THREE.Camera, html: string, cls: string, z = 0) {
    this.v.copy(pos).project(camera);
    if (this.v.z > 1 || this.v.x < -1.3 || this.v.x > 1.3 || this.v.y < -1.3 || this.v.y > 1.3) return;
    let e = this.pool.get(key);
    if (!e) {
      e = document.createElement('div');
      this.el.appendChild(e);
      this.pool.set(key, e);
    }
    if (e.dataset.html !== html) {
      e.innerHTML = html;
      e.dataset.html = html;
    }
    if (e.className !== cls) e.className = cls;
    const x = ((this.v.x + 1) / 2) * this.w;
    const y = ((1 - this.v.y) / 2) * this.h;
    e.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
    e.style.zIndex = String(Math.round(1000 - this.v.z * 500) + z);
    e.style.display = '';
    this.used.add(key);
  }

  end() {
    for (const [key, e] of this.pool) {
      if (!this.used.has(key) && e.style.display !== 'none') e.style.display = 'none';
    }
  }

  dispose() {
    this.el.remove();
  }
}

export function ring(p: number, color: string, waiting?: string) {
  const c = 2 * Math.PI * 15;
  const off = c * (1 - Math.max(0, Math.min(1, p)));
  return `<svg viewBox="0 0 40 40" width="38" height="38"><circle cx="20" cy="20" r="15" fill="rgba(0,0,0,0.35)" stroke="rgba(255,255,255,0.35)" stroke-width="5"/><circle cx="20" cy="20" r="15" fill="none" stroke="${color}" stroke-width="5" stroke-linecap="round" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}" transform="rotate(-90 20 20)"/></svg>${waiting ? `<div class="ring-wait">${waiting}</div>` : ''}`;
}

export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

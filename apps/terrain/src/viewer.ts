import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Solid } from './mesh';

const WALL_COLOR = new THREE.Color('#9a9a9a');

export class Viewer {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(40, 1, 0.1, 5000);
  private controls: OrbitControls;
  private mesh?: THREE.Mesh;
  private observer: ResizeObserver;

  constructor(private host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    host.appendChild(this.renderer.domElement);
    this.scene.background = new THREE.Color('#1d2128');
    this.camera.up.set(0, 0, 1);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 1.5;
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#445566', 1.6));
    const sun = new THREE.DirectionalLight('#ffffff', 1.8);
    sun.position.set(-1, -0.6, 1.2);
    this.scene.add(sun);
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(host);
    this.renderer.setAnimationLoop(() => {
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
    });
  }

  set spinning(on: boolean) {
    this.controls.autoRotate = on;
  }

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.host;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  show(solid: Solid, bands: Int8Array, colors: string[], refit: boolean) {
    const { positions, triangles } = solid;
    const n = triangles.length;
    const pos = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    const palette = colors.map((c) => new THREE.Color(c));
    for (let k = 0; k < n; k++) {
      const v = triangles[k];
      pos[k * 3] = positions[v * 3];
      pos[k * 3 + 1] = positions[v * 3 + 1];
      pos[k * 3 + 2] = positions[v * 3 + 2];
      const b = bands[Math.floor(k / 3)];
      const c = b >= 0 ? palette[b] : WALL_COLOR;
      col[k * 3] = c.r;
      col[k * 3 + 1] = c.g;
      col[k * 3 + 2] = c.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    geo.computeBoundingBox();
    const box = geo.boundingBox!;
    const center = box.getCenter(new THREE.Vector3());
    geo.translate(-center.x, -center.y, 0);

    if (this.mesh) {
      this.scene.remove(this.mesh);
      this.mesh.geometry.dispose();
    }
    this.mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 }));
    this.scene.add(this.mesh);

    if (refit) {
      const size = box.getSize(new THREE.Vector3());
      const r = Math.max(size.x, size.y, size.z);
      this.camera.position.set(0, -r * 1.4, r * 1.0);
      this.controls.target.set(0, 0, size.z / 3);
      this.camera.far = r * 20;
      this.camera.updateProjectionMatrix();
    }
  }
}

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Solid } from './mesh';
import type { PreviewMesh } from './preview';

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

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.host;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** Smooth triangle mesh with a color index per triangle (-1 = walls/bottom). */
  show(solid: Solid, bands: Int8Array, colors: string[], refit: boolean) {
    const { positions, triangles } = solid;
    const n = triangles.length;
    const pos = new Float32Array(n * 3);
    const idx = new Int8Array(n);
    for (let k = 0; k < n; k++) {
      const v = triangles[k];
      pos[k * 3] = positions[v * 3];
      pos[k * 3 + 1] = positions[v * 3 + 1];
      pos[k * 3 + 2] = positions[v * 3 + 2];
      idx[k] = bands[Math.floor(k / 3)];
    }
    this.setMesh(pos, idx, colors, refit);
  }

  /** The printed preview: whole layers, with layer lines drawn on vertical faces. */
  showPrinted(mesh: PreviewMesh, colors: string[], layerMm: number, refit: boolean) {
    this.setMesh(mesh.positions, mesh.colorIndex, colors, refit, { wall: mesh.wall, layerMm });
  }

  /** Changes only the palette of the current mesh (fast, for color pickers). */
  updateColors(colors: string[]) {
    if (!this.mesh || !this.colorIndex) return;
    const attr = this.mesh.geometry.getAttribute('color') as THREE.BufferAttribute;
    fillColors(attr.array as Float32Array, this.colorIndex, colors);
    attr.needsUpdate = true;
  }

  private colorIndex?: Int8Array;

  private setMesh(pos: Float32Array, idx: Int8Array, colors: string[], refit: boolean, layers?: { wall: Float32Array; layerMm: number }) {
    const col = new Float32Array(pos.length);
    fillColors(col, idx, colors);
    this.colorIndex = idx;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (layers) geo.setAttribute('aWall', new THREE.BufferAttribute(layers.wall, 1));
    geo.computeVertexNormals();
    geo.computeBoundingBox();
    const box = geo.boundingBox!;
    const center = box.getCenter(new THREE.Vector3());
    geo.translate(-center.x, -center.y, 0);

    if (this.mesh) {
      this.scene.remove(this.mesh);
      this.mesh.geometry.dispose();
      (this.mesh.material as THREE.Material).dispose();
    }
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85 });
    if (layers) addLayerLines(material, layers.layerMm);
    this.mesh = new THREE.Mesh(geo, material);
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

/** Darkens a thin line at every layer boundary on vertical faces, like the ridges of a real print. */
function addLayerLines(material: THREE.MeshStandardMaterial, layerMm: number) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uLayer = { value: layerMm };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aWall;\nvarying float vWall;\nvarying float vZ;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWall = aWall;\nvZ = position.z;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uLayer;\nvarying float vWall;\nvarying float vZ;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float f = fract(vZ / uLayer);
        float ridge = 1.0 - smoothstep(0.0, 0.18, f) * smoothstep(1.0, 0.82, f);
        diffuseColor.rgb *= 1.0 - 0.28 * ridge * step(0.5, vWall);`,
      );
  };
}

function fillColors(col: Float32Array, idx: Int8Array, colors: string[]) {
  const palette = colors.map((c) => new THREE.Color(c));
  for (let k = 0; k < idx.length; k++) {
    const c = idx[k] >= 0 ? palette[idx[k]] : WALL_COLOR;
    col[k * 3] = c.r;
    col[k * 3 + 1] = c.g;
    col[k * 3 + 2] = c.b;
  }
}

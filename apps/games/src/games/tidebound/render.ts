// Tidebound's drawing: the ocean, sky, day and night, storms and fog, the ship and its crew, enemies, effects.
import * as THREE from 'three';
import { OutlineEffect } from 'three/examples/jsm/effects/OutlineEffect.js';
import type { Character } from '../../hub/character';
import { randomCharacter } from '../../hub/character';
import { animate, cloneRig, healthBar, nameTag, type Rig } from '../zombie-invasion/models';
import {
  BRAM_LOOK, CORALIE_LOOK, PIP_LOOK, WREN_LOOK, barrelBoat, bubbleHelmet, buildBarnacle, buildBuoy, buildFloat, buildMaw, buildThunderfin, buildCrab, buildEel, buildLeviathan, buildLighthouse,
  buildPearl, buildSailor, SAILOR_CHEST, SAILOR_TOP, buildDigMark, flagTex, paintedSailTex, shovel, buildShip, buildTentacle, buildWorld, fishingRod, glow, softDot, symbolTex, type ShipModel, type WorldModel,
} from './models';
import { CHESTS, ES, EK, PR, lanternPos } from './sim';
import { PEARLS, RING_ANSWER, RING_NAMES } from './data';
import { FL } from './voyage';
import {
  BRAM_SPOT, DECK_Y, LOGS, NEST_Y, PLACES, QUARTER_Y, STATIONS, TABLETS, TEMPLE, WORLD, deckY, groundAt, logAt, waveH,
} from './world';

export interface ShownP {
  id: number; me: boolean; name: string; look: Character; mode: number; x: number; y: number; z: number; yaw: number; pitch: number;
  hp: number; station: number; swing: number; dead: boolean; anim: number;
}
export interface Env { tod: number; storm: number; fog: number; under: boolean; t: number }

interface PersonV { rig: Rig & { cutlass?: THREE.Object3D }; key: string; tag: THREE.Sprite | null; helmet: THREE.Mesh; rod: THREE.Object3D; spade: THREE.Object3D; barrel: THREE.Group; lastSwing: number; swingT: number; px: number; py: number; pz: number; speed: number; mode: number; base: THREE.Vector3; swimT?: number; swimLast?: number }
interface EnemyV { kind: number; o: THREE.Object3D; x: number; y: number; z: number; yaw: number; tx: number; ty: number; tz: number; tyaw: number; hp: number; st: number; bar?: THREE.Sprite; barV: number; seen: boolean; dying: number; t: number; parts?: ReturnType<typeof buildLeviathan> }
interface Particle { s: THREE.Sprite; vx: number; vy: number; vz: number; g: number; life: number; max: number; grow: number; fade: boolean }

const lerpAngle = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

// ---------- sky and water shaders ----------
const SKY_VS = `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`;
const SKY_FS = `uniform vec3 uTop, uHorizon, uSunCol; uniform vec3 uSunDir; uniform float uNight; varying vec3 vDir;
float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,45.164))) * 43758.5453); }
void main(){
  vec3 d = normalize(vDir);
  float y = clamp(d.y, -0.2, 1.0);
  vec3 col = mix(uHorizon, uTop, pow(max(y, 0.0), 0.55));
  float s = max(dot(d, normalize(uSunDir)), 0.0);
  col += uSunCol * (pow(s, 900.0) * 2.5 + pow(s, 12.0) * 0.35);
  if (uNight > 0.0) { vec3 q = floor(d * 260.0); float st = step(0.996, h(q)) * uNight * smoothstep(0.0, 0.25, y); col += vec3(st); }
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;
const WATER_VS = `uniform float uTime, uStorm; varying vec3 vW; varying float vH;
#include <fog_pars_vertex>
void main(){
  vec4 w = modelMatrix * vec4(position, 1.0);
  float a = 0.35 + uStorm * 1.1;
  float h = a * (sin(w.x * 0.06 + uTime * 0.9) * 0.5 + sin(w.z * 0.08 - uTime * 1.1) * 0.35 + sin((w.x + w.z) * 0.11 + uTime * 1.6) * 0.15);
  h += (0.07 + uStorm * 0.2) * sin(w.x * 0.7 + uTime * 2.3) * cos(w.z * 0.6 - uTime * 1.7);
  w.y += h; vH = h / a; vW = w.xyz;
  vec4 mvPosition = viewMatrix * w;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const WATER_FS = `uniform sampler2D uDepth; uniform float uWorld, uTime, uStorm; uniform vec3 uDeep, uShallow, uSky, uSunCol, uSunDir, uUnder;
varying vec3 vW; varying float vH;
#include <fog_pars_fragment>
void main(){
  vec2 uv = vW.xz / (2.0 * uWorld) + 0.5;
  float ground = texture2D(uDepth, uv).r * 70.0 - 60.0;
  float depth = clamp(-ground, 0.0, 60.0);
  vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
  if (n.y < 0.0) n = -n;
  vec3 v = normalize(cameraPosition - vW);
  if (!gl_FrontFacing) {
    float k = pow(max(dot(-n, v), 0.0), 2.0);
    gl_FragColor = vec4(mix(uUnder * 0.7, uUnder * 1.6 + 0.15, k), 0.85);
  } else {
    vec3 col = mix(uShallow, uDeep, smoothstep(0.3, 20.0, depth));
    float fres = pow(1.0 - max(dot(n, v), 0.0), 3.0);
    col = mix(col, uSky, fres * 0.55);
    vec3 hv = normalize(normalize(uSunDir) + v);
    col += uSunCol * pow(max(dot(n, hv), 0.0), 140.0) * 1.6;
    float ripple = 0.5 + 0.5 * sin(vW.x * 1.3 + uTime * 2.0) * sin(vW.z * 1.1 - uTime * 1.7);
    float foam = smoothstep(1.6, 0.15, depth) * (0.45 + 0.55 * ripple) + smoothstep(0.75, 1.05, vH) * (0.25 + uStorm * 0.5) * ripple;
    col = mix(col, vec3(0.96, 0.99, 1.0), clamp(foam, 0.0, 1.0) * 0.85);
    float alpha = mix(0.55, 0.93, smoothstep(0.0, 7.0, depth));
    gl_FragColor = vec4(col, alpha);
  }
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

const SKIES = [
  // tod, top, horizon, sun color, sun power, hemi power, fog color
  [0.0, '#081030', '#1c2c54', '#8aa0d8', 0.7, 0.75, '#1a2844'],
  [0.22, '#203a78', '#e89a78', '#ffb888', 1.3, 1.1, '#8a7a90'],
  [0.32, '#3a86d8', '#bfe6ff', '#fff2dc', 2.6, 1.7, '#b8dcf0'],
  [0.68, '#3a86d8', '#c8e8ff', '#fff2dc', 2.6, 1.7, '#b8dcf0'],
  [0.78, '#4a3a8a', '#ff9a62', '#ffa070', 1.6, 1.2, '#c88a80'],
  [0.86, '#14204a', '#5a3a6a', '#a090d0', 0.8, 0.85, '#2a2a4a'],
  [1.0, '#081030', '#1c2c54', '#8aa0d8', 0.7, 0.75, '#1a2844'],
] as const;

const isShip = (k: number) => k === EK.ghost || k === EK.galleon || k === EK.fire;
const tmpTag = new THREE.Vector3(), tmpV = new THREE.Vector3();

export class View {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  /** name tags that hide when the camera is right next to them */
  tags: THREE.Sprite[] = [];
  camera = new THREE.PerspectiveCamera(62, 1, 0.1, 1600);
  ship: ShipModel;
  world: WorldModel;
  private outline: OutlineEffect;
  private sky: THREE.Mesh;
  private skyU: Record<string, THREE.IUniform>;
  private water: THREE.Mesh;
  private waterU: Record<string, THREE.IUniform>;
  private sun = new THREE.DirectionalLight('#ffffff', 2.5);
  private hemi = new THREE.HemisphereLight('#cfe8ff', '#5a6a5a', 1.6);
  private fog = new THREE.FogExp2('#b8dcf0', 0.0016);
  private rain: THREE.Points;
  private people = new Map<number, PersonV>();
  private enemies = new Map<number, EnemyV>();
  private ballPool: THREE.Mesh[] = [];
  private firePool: THREE.Group[] = [];
  private leakMarks = new Map<number, THREE.Group>();
  private parts: Particle[] = [];
  private spritePool: THREE.Sprite[] = [];
  private npcRigs: { rig: Rig; x: number; y: number; z: number; yaw: number; phase: number; cheer?: boolean }[] = [];
  private bram: Rig;
  private racers: THREE.Group[] = [];
  private lighthouseRings = -1;
  private dropPearl: THREE.Group;
  private flash = 0;
  private time = 0;
  private phone: boolean;
  private fireworkT = 0;
  private ghostTemplate: ShipModel | null = null;
  private doorOpenT = -1;
  private nextGate = -1;
  turtlePos = new THREE.Vector3(TEMPLE.x, TEMPLE.floor + 7, TEMPLE.z + 10);
  shipY = 0; shipRoll = 0; shipPitch = 0;
  private turtleHold = 0;
  private wakes: THREE.Sprite[] = [];

  constructor(private canvas: HTMLCanvasElement, phone: boolean) {
    this.phone = phone;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !phone, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(phone ? 1.5 : 2, devicePixelRatio));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = !phone;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene.fog = this.fog;
    this.scene.add(this.hemi);
    this.sun.castShadow = !phone;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -40; sc.right = sc.top = 40; sc.near = 1; sc.far = 260;
    this.sun.shadow.bias = -0.0006;
    this.scene.add(this.sun, this.sun.target);
    this.scene.add(this.camera);
    // sky
    this.skyU = { uTop: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uSunCol: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uNight: { value: 0 } };
    const skyM = new THREE.ShaderMaterial({ uniforms: this.skyU, vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false });
    skyM.userData.outlineParameters = { visible: false };
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1200, 32, 16), skyM);
    this.sky.renderOrder = -10;
    this.scene.add(this.sky);
    // water: a big grid that follows the camera
    const depthTex = this.depthTexture();
    this.waterU = {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      uTime: { value: 0 }, uStorm: { value: 0 }, uDepth: { value: depthTex }, uWorld: { value: WORLD },
      uDeep: { value: new THREE.Color('#0b4a78') }, uShallow: { value: new THREE.Color('#3fd8c8') }, uSky: { value: new THREE.Color('#bfe6ff') },
      uSunCol: { value: new THREE.Color('#fff') }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uUnder: { value: new THREE.Color('#2a8aa8') },
    };
    const wm = new THREE.ShaderMaterial({ uniforms: this.waterU, vertexShader: WATER_VS, fragmentShader: WATER_FS, transparent: true, side: THREE.DoubleSide, fog: true, depthWrite: false });
    wm.userData.outlineParameters = { visible: false };
    const seg = phone ? 140 : 220;
    this.water = new THREE.Mesh(new THREE.PlaneGeometry(1100, 1100, seg, seg).rotateX(-Math.PI / 2), wm);
    this.water.renderOrder = 5;
    this.water.frustumCulled = false;
    this.scene.add(this.water);
    // rain
    const rn = phone ? 1200 : 3000, rp = new Float32Array(rn * 3);
    for (let i = 0; i < rn; i++) { rp[i * 3] = (Math.random() - 0.5) * 80; rp[i * 3 + 1] = Math.random() * 40; rp[i * 3 + 2] = (Math.random() - 0.5) * 80; }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
    this.rain = new THREE.Points(rg, new THREE.PointsMaterial({ color: '#cfe8ff', size: 0.12, transparent: true, opacity: 0.6, depthWrite: false }));
    this.rain.frustumCulled = false;
    this.rain.visible = false;
    this.scene.add(this.rain);
    // the world and the ship
    this.world = buildWorld(CHESTS);
    this.scene.add(this.world.g);
    this.ship = buildShip(false);
    this.scene.add(this.ship.g);
    this.bram = buildSailor(BRAM_LOOK, { beard: '#f4f0ea', cutlass: false });
    this.bram.root.position.set(BRAM_SPOT.x, QUARTER_Y, BRAM_SPOT.z);
    this.bram.root.rotation.y = -0.4;
    const bramTag = nameTag('Captain Bram', '#ffd36a');
    bramTag.position.y = SAILOR_TOP + 0.45;
    this.tags.push(bramTag);
    this.bram.root.add(bramTag);
    this.ship.g.add(this.bram.root);
    for (const [id, look, label] of [['wren', WREN_LOOK, 'Wren the Shipwright'], ['pip', PIP_LOOK, 'Mayor Pip'], ['coralie', CORALIE_LOOK, 'Coralie']] as const) {
      const [x, y, z, yaw] = this.world.npcSpots[id];
      const rig = buildSailor(look, { cutlass: false });
      const tag = nameTag(label, '#ffd36a');
      tag.position.y = SAILOR_TOP + 0.45;
      this.tags.push(tag);
      rig.root.add(tag);
      rig.root.position.set(x, y, z);
      rig.root.rotation.y = yaw;
      this.scene.add(rig.root);
      this.npcRigs.push({ rig, x, y, z, yaw, phase: Math.random() * 6 });
    }
    const templates = Array.from({ length: 5 }, () => buildSailor(randomCharacter(), { cutlass: false }));
    this.world.villagers.forEach(([x, y, z, yaw], i) => {
      const rig = cloneRig(templates[i % templates.length]);
      rig.root.position.set(x, y, z);
      rig.root.rotation.y = yaw;
      this.scene.add(rig.root);
      this.npcRigs.push({ rig, x, y, z, yaw, phase: Math.random() * 6, cheer: true });
    });
    this.dropPearl = buildPearl(PEARLS[2].color);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 80, 10, 1, true), new THREE.MeshBasicMaterial({ color: '#b9a8ff', transparent: true, opacity: 0.25, depthWrite: false, toneMapped: false }));
    beam.position.y = 40;
    beam.material.userData.outlineParameters = { visible: false };
    this.dropPearl.add(beam);
    this.dropPearl.visible = false;
    this.scene.add(this.dropPearl);
    // tablets show their ring's symbol
    this.world.g.traverse((o) => {
      if (o.userData.tablet === undefined) return;
      const ring = o.userData.tablet as number;
      const plate = (o as THREE.Group).children[1] as THREE.Mesh;
      (plate.material as THREE.MeshToonMaterial).map = symbolTex(RING_ANSWER[ring], `${RING_NAMES[ring]} ring`);
    });
    for (let i = 0; i < 12; i++) { const w = this.sprite(softDot('#ffffff')); w.material.opacity = 0; this.wakes.push(w); }
    this.outline = new OutlineEffect(this.renderer, { defaultThickness: phone ? 0.0045 : 0.0032, defaultColor: [0.06, 0.07, 0.09], defaultAlpha: 0.9 });
    this.resize();
  }

  private depthTexture() {
    const N = 512, data = new Uint8Array(N * N * 4);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = ((i + 0.5) / N - 0.5) * 2 * WORLD, z = ((j + 0.5) / N - 0.5) * 2 * WORLD;
      const v = Math.max(0, Math.min(255, Math.round(((groundAt(x, z) + 60) / 70) * 255)));
      const k = (j * N + i) * 4;
      data[k] = v; data[k + 1] = v; data[k + 2] = v; data[k + 3] = 255;
    }
    const t = new THREE.DataTexture(data, N, N);
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  }

  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // ---------- the ship ----------
  setShip(x: number, z: number, h: number, sail: number, turn: number, sinking: boolean, dt: number, storm: number) {
    const g = this.ship.g;
    const t = this.time;
    const bob = waveH(x, z, t, storm);
    const fwd = waveH(x + Math.sin(h) * 8, z + Math.cos(h) * 8, t, storm) - waveH(x - Math.sin(h) * 8, z - Math.cos(h) * 8, t, storm);
    const side = waveH(x + Math.cos(h) * 3, z - Math.sin(h) * 3, t, storm) - waveH(x - Math.cos(h) * 3, z + Math.sin(h) * 3, t, storm);
    this.shipY += ((sinking ? this.shipY - 3 * dt * 6 : bob) - this.shipY) * Math.min(1, dt * 6);
    this.shipPitch += (-fwd * 0.04 - this.shipPitch) * Math.min(1, dt * 4);
    this.shipRoll += (side * 0.08 + turn * 0.04 - this.shipRoll) * Math.min(1, dt * 4);
    g.position.set(x, this.shipY, z);
    g.rotation.set(this.shipPitch, h, this.shipRoll, 'YXZ');
    this.ship.wheel.rotation.z = -turn * 1.6;
    const fill = [0.15, 0.55, 0.8, 1][sail] ?? 1;
    for (const s of this.ship.sails) s.scale.set(1, Math.max(0.15, fill), 0.4 + fill * 0.8);
    const fl = this.ship.flag.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < fl.count; i++) { const fx = fl.getX(i); fl.setZ(i, Math.sin(fx * 2 - t * 6) * 0.15 * fx); }
    fl.needsUpdate = true;
    g.updateMatrixWorld(true);
    // a wake behind the ship
    for (let i = 0; i < this.wakes.length; i++) {
      const w = this.wakes[i];
      const k = ((t * 1.4 + i / this.wakes.length) % 1);
      const back = 10 + k * 26;
      w.position.set(x - Math.sin(h) * back + Math.cos(h) * (i % 2 ? 2 : -2) * k * 2, 0.15, z - Math.cos(h) * back - Math.sin(h) * (i % 2 ? 2 : -2) * k * 2);
      w.scale.setScalar(2 + k * 5);
      w.material.opacity = Math.max(0, 0.45 * (1 - k)) * Math.min(1, sail / 2);
    }
  }

  setCannons(cn: number[]) {
    STATIONS.forEach((st, i) => {
      if (!st.side) return;
      const k = i - 1, piv = this.ship.cannons[k];
      piv.rotation.set(0, 0, 0);
      piv.rotation.y = -(cn[k * 3] ?? 0) / 100 * st.side;
      piv.rotation.z = ((cn[k * 3 + 1] ?? 10) / 100) * st.side;
    });
  }

  /** Ship-local to world, using the ship as drawn (bobbing and rolling). */
  shipToWorld(lx: number, ly: number, lz: number, out = new THREE.Vector3()) { return out.set(lx, ly, lz).applyMatrix4(this.ship.g.matrixWorld); }

  setLeaks(lk: number[]) {
    const seen = new Set<number>();
    for (let i = 0; i < lk.length; i += 4) {
      const id = lk[i];
      seen.add(id);
      let m = this.leakMarks.get(id);
      if (!m) {
        m = new THREE.Group();
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.6, 20).rotateX(-Math.PI / 2), glow('#ff6040', 1.4));
        ring.position.y = 0.05;
        m.add(ring);
        for (let k = 0; k < 3; k++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDot('#bfefff'), transparent: true, depthWrite: false })); sp.scale.setScalar(0.4); m.add(sp); }
        this.ship.g.add(m);
        this.leakMarks.set(id, m);
      }
      const lx = lk[i + 1] / 100, lz = lk[i + 2] / 100;
      m.position.set(lx, deckY(lz), lz);
      m.children.forEach((c, k) => { if (c instanceof THREE.Sprite) { const ph = (this.time * 1.8 + k / 3) % 1; c.position.set(Math.sin(k * 2) * 0.15, ph * 1.2, Math.cos(k * 2) * 0.15); c.material.opacity = 1 - ph; } });
      m.scale.setScalar(1 - (lk[i + 3] / 100) * 0.6);
    }
    for (const [id, m] of this.leakMarks) if (!seen.has(id)) { m.removeFromParent(); this.leakMarks.delete(id); }
  }

  // ---------- people ----------
  setPeople(list: ShownP[], dt: number) {
    const seen = new Set<number>();
    for (const s of list) {
      seen.add(s.id);
      const key = JSON.stringify(s.look) + s.name;
      let v = this.people.get(s.id);
      if (v && v.key !== key) { v.rig.root.removeFromParent(); this.people.delete(s.id); v = undefined; }
      if (!v) {
        const rig = buildSailor(s.look);
        const tag = s.me ? null : nameTag(s.name);
        if (tag) { tag.position.y = SAILOR_TOP + 0.45; rig.root.add(tag); this.tags.push(tag); }
        const helmet = bubbleHelmet();
        helmet.visible = false;
        rig.head.add(helmet);
        const rod = fishingRod();
        rod.visible = false;
        rig.hand[1].add(rod);
        const spade = shovel();
        spade.visible = false;
        rig.hand[1].add(spade);
        const barrel = barrelBoat();
        barrel.visible = false;
        rig.root.add(barrel);
        v = { rig, key, tag, helmet, rod, spade, barrel, lastSwing: s.swing, swingT: 1, px: s.x, py: s.y, pz: s.z, speed: 0, mode: -1, base: new THREE.Vector3(s.x, s.y, s.z) };
        this.people.set(s.id, v);
      }
      const r = v.rig.root;
      if (v.mode !== s.mode) {
        r.removeFromParent();
        (s.mode === 0 ? this.ship.g : this.scene).add(r);
        v.mode = s.mode;
        r.position.set(s.x, s.y, s.z);
        v.base.set(s.x, s.y, s.z);
        v.px = s.x; v.py = s.y; v.pz = s.z;
      }
      if (s.swing !== v.lastSwing) { v.lastSwing = s.swing; v.swingT = 0; }
      v.swingT = Math.min(1, v.swingT + dt / 0.3);
      const moved = Math.hypot(s.x - v.px, s.z - v.pz) / Math.max(dt, 0.001);
      v.speed += (Math.min(8, moved) - v.speed) * Math.min(1, dt * 10);
      v.px = s.x; v.py = s.y; v.pz = s.z;
      if (s.me) v.base.set(s.x, s.y, s.z);
      else v.base.lerp(tmpV.set(s.x, s.y, s.z), Math.min(1, dt * 12));
      r.position.copy(v.base);
      // yaw first, then lean: a swimmer leans forward the way they face
      r.rotation.order = 'YXZ';
      r.rotation.set(0, s.yaw, 0);
      const swim = s.anim === 1 || s.anim === 2;
      const racing = s.mode === 2;
      v.helmet.visible = s.anim === 2;
      v.rod.visible = s.anim === 3;
      v.spade.visible = s.anim === 4;
      if (v.rig.cutlass) v.rig.cutlass.visible = s.anim === 0 && !racing && s.station < 0;
      v.barrel.visible = racing;
      animate(v.rig, this.time, s.dead || swim || racing ? 0 : v.speed, 0, s.anim === 3 || racing ? {} : { swing: v.swingT });
      if (swim) this.swimPose(v, s, r);
      else if (racing) {
        v.rig.hips.position.y = 0.75;
        v.barrel.position.y = -0.05 + Math.sin(this.time * 3 + s.id) * 0.06;
        const oar = v.barrel.getObjectByName('oar')!;
        oar.rotation.x = Math.sin(this.time * 8) * 0.5;
        v.rig.arm[0].rotation.set(-1.2 + Math.sin(this.time * 8) * 0.4, 0, 0.5); v.rig.arm[1].rotation.set(-1.2 - Math.sin(this.time * 8) * 0.4, 0, -0.5);
        r.position.y = waveH(s.x, s.z, this.time) + 0.1;
      } else if (s.station === 0) {
        v.rig.arm[0].rotation.set(-1.2, 0, 0.2); v.rig.arm[1].rotation.set(-1.2, 0, -0.2);
      } else if (s.station >= 1 && s.station <= 4) {
        v.rig.hips.position.y = 0.85;
        v.rig.knee[0].rotation.x = v.rig.knee[1].rotation.x = 0.8; v.rig.leg[0].rotation.x = v.rig.leg[1].rotation.x = -0.6;
        v.rig.arm[0].rotation.set(-1.1, 0, 0.3); v.rig.arm[1].rotation.set(-1.1, 0, -0.3);
      } else if (s.anim === 4) {
        // digging: bend over and scoop
        const k = Math.sin(this.time * 9 + s.id);
        v.rig.torso.rotation.x = 0.45 + k * 0.15;
        v.rig.arm[0].rotation.set(-0.9 - k * 0.4, 0, 0.35); v.rig.arm[1].rotation.set(-0.9 - k * 0.4, 0, -0.2);
        v.rig.elbow[0].rotation.x = v.rig.elbow[1].rotation.x = -0.5;
      } else if (s.anim === 3) {
        v.rig.arm[1].rotation.set(-0.9, 0, -0.1); v.rig.elbow[1].rotation.x = -0.3;
      }
      if (s.dead) { r.rotation.x = -Math.PI / 2; r.position.y = s.y + 0.2; }
      if (v.tag) v.tag.visible = !s.dead;
    }
    for (const [id, v] of this.people) if (!seen.has(id)) { v.rig.root.removeFromParent(); this.people.delete(id); }
  }

  private paintNow = '';
  /** Hoist the crew's sail and flag. */
  setPaint(sail: string, flag: string) {
    if (this.paintNow === sail + flag) return;
    this.paintNow = sail + flag;
    const sm = this.ship.sails[0].material as THREE.MeshToonMaterial;
    sm.map = paintedSailTex(sail); sm.needsUpdate = true;
    const fm = this.ship.flag.material as THREE.MeshToonMaterial;
    fm.map = flagTex(flag); fm.color.set('#ffffff'); fm.needsUpdate = true;
  }

  private marks: THREE.Group[] = [];
  private markKey = '';
  /** The ❌ for every treasure map the crew holds. */
  setMaps(spots: { x: number; y: number; z: number }[]) {
    const key = spots.map((d) => `${d.x},${d.z}`).join(';');
    if (key === this.markKey) return;
    this.markKey = key;
    for (const m of this.marks) m.removeFromParent();
    this.marks = spots.map((d) => { const g = buildDigMark(); g.position.set(d.x, d.y + 0.02, d.z); this.scene.add(g); return g; });
  }
  /** Dig progress makes a little dirt pile grow on the ❌. */
  setDigs(spots: { x: number; z: number }[], prog: number[]) {
    for (const m of this.marks) {
      const i = spots.findIndex((d) => Math.abs(d.x - m.position.x) < 0.01 && Math.abs(d.z - m.position.z) < 0.01);
      const mound = m.getObjectByName('mound')!;
      mound.scale.setScalar(Math.max(0.01, i >= 0 ? prog[i] : 0));
      const beam = m.getObjectByName('beam') as THREE.Mesh;
      (beam.material as THREE.MeshBasicMaterial).opacity = 0.16 + Math.sin(this.time * 2.5) * 0.06;
    }
  }

  /**
   * Swimming: the body lies level (or tips with the dive), turning around the chest, not the feet. At the top:
   * a front crawl with the head up and a flutter kick. Under water: a slow breaststroke and frog kick.
   */
  private swimPose(v: PersonV, s: ShownP, r: THREE.Object3D) {
    const rig = v.rig, dive = s.anim === 2;
    const lean = dive ? Math.max(0.35, Math.min(2.5, 1.5 - s.pitch * 0.9)) : 1.42;
    r.rotation.set(lean, s.yaw, 0);
    // put the chest where the swimmer is: at the surface it sits just under the water, so the head is out
    const chest = tmpV.set(0, SAILOR_CHEST, 0).applyEuler(r.rotation);
    r.position.set(v.base.x - chest.x, v.base.y + (dive ? 0.6 : 0.7) - chest.y, v.base.z - chest.z);
    const pace = 0.45 + Math.min(1, v.speed / 3.5) * 0.55;
    v.swimT = (v.swimT ?? 0) + (dive ? 3.2 : 5.5) * pace * (this.time - (v.swimLast ?? this.time));
    v.swimLast = this.time;
    const k = v.swimT + s.id;
    rig.hips.position.y = 0.93;
    rig.torso.rotation.set(0, 0, 0);
    if (!dive) {
      // front crawl: each arm turns all the way round, half a turn apart, and the body rolls with it
      for (const i of [0, 1]) {
        const a = -Math.PI + ((k + i * Math.PI) % (Math.PI * 2));
        rig.arm[i].rotation.set(a, 0, (i ? -1 : 1) * 0.18);
        rig.elbow[i].rotation.x = a > 0 ? -0.9 : -0.15; // bend coming back over the water
        rig.leg[i].rotation.set(Math.sin(k * 2.2 + i * Math.PI) * 0.32, 0, (i ? -1 : 1) * 0.05);
        rig.knee[i].rotation.x = 0.12 + Math.max(0, Math.sin(k * 2.2 + i * Math.PI)) * 0.25;
      }
      rig.torso.rotation.y = Math.sin(k) * 0.28;
      rig.head.rotation.set(-1.05, -Math.sin(k) * 0.2, 0); // look ahead, out of the water
    } else {
      // breaststroke: arms sweep out and back together, then the legs kick
      const p = Math.sin(k), pull = Math.max(0, p), kick = Math.max(0, -p);
      for (const i of [0, 1]) {
        const sd = i ? -1 : 1;
        rig.arm[i].rotation.set(-2.95 + pull * 1.3, 0, sd * (0.15 + pull * 1.0));
        rig.elbow[i].rotation.x = -0.2 - pull * 0.6;
        rig.leg[i].rotation.set(-0.15 - kick * 0.5, 0, sd * (0.08 + kick * 0.45));
        rig.knee[i].rotation.x = 0.15 + kick * 1.3;
      }
      rig.head.rotation.set(-0.55, 0, 0);
    }
  }

  // ---------- enemies ----------
  private makeEnemy(kind: number): EnemyV['o'] & { userData: Record<string, unknown> } {
    if (kind === EK.fin) return buildThunderfin();
    if (kind === EK.shell) return buildBarnacle();
    if (kind === EK.maw) return buildMaw();
    if (isShip(kind)) {
      this.ghostTemplate ??= buildShip(true);
      const g = this.ghostTemplate.g.clone(true);
      const l = new THREE.PointLight(kind === EK.fire ? '#ff7a2a' : '#5affb0', kind === EK.fire ? 160 : 60, 40, 1.5);
      if (kind === EK.galleon) g.scale.setScalar(1.45);
      if (kind === EK.fire) {
        g.scale.setScalar(0.7);
        for (let k = 0; k < 6; k++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDot(k % 2 ? '#ffb03a' : '#ff5a1a'), transparent: true, depthWrite: false })); s.scale.setScalar(7 + (k % 3) * 2); s.position.set((k % 2 ? 1 : -1) * 1.5, 4 + (k % 3) * 3, -7 + k * 3); g.add(s); }
      }
      l.position.set(0, 5, 0);
      g.add(l);
      return g;
    }
    if (kind === EK.eel) return buildEel();
    if (kind === EK.crab) return buildCrab();
    if (kind === EK.tentacle) return buildTentacle();
    return new THREE.Group();
  }

  setEnemies(es: number[], dt: number) {
    for (const v of this.enemies.values()) v.seen = false;
    for (let i = 0; i < es.length; i += ES) {
      const id = es[i], kind = es[i + 1];
      const x = es[i + 2] / 100, y = es[i + 3] / 100, z = es[i + 4] / 100, yaw = es[i + 5] / 100, hp = es[i + 6], st = es[i + 7];
      let v = this.enemies.get(id);
      if (!v) {
        let o: THREE.Object3D, parts: EnemyV['parts'];
        if (kind === EK.leviathan) { parts = buildLeviathan(); o = parts.g; }
        else o = this.makeEnemy(kind);
        o.position.set(x, y, z);
        this.scene.add(o);
        v = { kind, o, x, y, z, yaw, tx: x, ty: y, tz: z, tyaw: yaw, hp, st, barV: -1, seen: true, dying: 0, t: 0, parts };
        if (isShip(kind) || kind === EK.crab || kind === EK.eel || kind === EK.tentacle) {
          v.bar = healthBar(1, isShip(kind) ? '#5affb0' : '#e0443c');
          v.bar.position.y = isShip(kind) ? 12 : kind === EK.tentacle ? 14 : 1.4;
          if (isShip(kind) || kind === EK.tentacle) v.bar.scale.set(5, 0.55, 1);
          o.add(v.bar);
        }
        this.enemies.set(id, v);
      }
      v.seen = true;
      v.tx = x; v.ty = y; v.tz = z; v.tyaw = yaw; v.hp = hp; v.st = st;
      if (v.bar && v.barV !== hp) {
        v.barV = hp;
        const nb = healthBar(Math.max(0, hp / 100), isShip(v.kind) ? '#5affb0' : '#e0443c');
        nb.position.copy(v.bar.position); nb.scale.copy(v.bar.scale);
        v.bar.material.map?.dispose(); v.bar.material.dispose();
        v.bar.removeFromParent(); v.o.add(nb); v.bar = nb;
        v.bar.visible = hp < 100;
      }
    }
    for (const [id, v] of this.enemies) {
      if (!v.seen && !v.dying) {
        if (isShip(v.kind)) { v.dying = 3.5; } else if (v.kind === EK.tentacle) v.dying = 1; else { v.o.removeFromParent(); this.enemies.delete(id); continue; }
      }
      v.t += dt;
      if (v.dying) {
        v.dying -= dt;
        if (isShip(v.kind)) { v.o.position.y -= dt * 2.4; v.o.rotation.z += dt * 0.15; }
        else v.o.position.y -= dt * 14;
        if (v.dying <= 0) { v.o.removeFromParent(); this.enemies.delete(id); }
        continue;
      }
      const k = Math.min(1, dt * 6);
      v.x += (v.tx - v.x) * k; v.y += (v.ty - v.y) * k; v.z += (v.tz - v.z) * k;
      v.yaw = lerpAngle(v.yaw, v.tyaw, k);
      const o = v.o;
      if (isShip(v.kind)) {
        o.position.set(v.x, waveH(v.x, v.z, this.time) * 0.8, v.z);
        o.rotation.set(Math.sin(this.time * 0.9 + id) * 0.04, v.yaw, Math.sin(this.time * 0.7 + id) * 0.06, 'YXZ');
      } else if (v.kind === EK.eel) {
        o.position.set(v.x, v.y, v.z);
        o.rotation.y = v.yaw;
        o.children.forEach((c, n) => { c.position.x = Math.sin(this.time * 8 - n * 0.7) * 0.18 * n * 0.3; });
      } else if (v.kind === EK.crab) {
        o.position.set(v.x, v.y, v.z);
        o.rotation.y = v.yaw;
        const cl = o.getObjectByName('clawL'), cr = o.getObjectByName('clawR');
        if (cl && cr) { cl.rotation.x = Math.sin(this.time * 9) * 0.3; cr.rotation.x = -Math.sin(this.time * 9) * 0.3; }
        o.position.y += Math.abs(Math.sin(this.time * 14)) * 0.05;
      } else if (v.kind === EK.tentacle) {
        o.position.set(v.x, 0, v.z);
        const rise = Math.min(1, v.t / 1.5);
        o.scale.setScalar(0.3 + rise * 0.7);
        const shipA = Math.atan2(this.ship.g.position.x - v.x, this.ship.g.position.z - v.z);
        o.rotation.y = shipA;
        for (let n = 1; n < 10; n++) {
          const seg = o.getObjectByName(`t${n}`)!;
          if (v.st === 2) seg.rotation.x = 0.28; // slam toward the ship
          else if (v.st === 1) seg.rotation.x = -0.12 - Math.sin(this.time * 2 + n * 0.4) * 0.06 - Math.min(1, v.t / 7) * 0.05; // winding up
          else seg.rotation.x = Math.sin(this.time * 2 + n * 0.5) * 0.1;
          seg.rotation.z = Math.sin(this.time * 1.5 + n * 0.6) * 0.08;
        }
      } else if (v.kind === EK.fin) {
        // low and sneaky while circling, high out of the water in a charge, belly up when dizzy
        const deep = v.st === 0 ? -2.6 : v.st === 1 ? -1.2 : v.st === 2 ? 0.6 : 0.4;
        o.position.set(v.x, o.position.y + (deep - o.position.y) * Math.min(1, dt * 3), v.z);
        o.rotation.set(v.st === 2 ? -0.08 : 0, v.yaw, v.st === 3 ? Math.sin(this.time * 3) * 0.5 : Math.sin(this.time * 1.5) * 0.06, 'YXZ');
        const tail = o.getObjectByName('tail'), dz = o.getObjectByName('dizzy');
        if (tail) tail.rotation.y = Math.sin(this.time * (v.st === 2 ? 16 : 5)) * 0.4;
        if (dz) { dz.visible = v.st === 3; dz.rotation.y = this.time * 3; }
        if (v.st === 1 && Math.random() < dt * 20) this.burst(v.x, 0.5, v.z, '#ffe25a', 2, 7, 1, 0.5, 0, true);
        if (v.st === 2 && Math.random() < dt * 40) this.burst(v.x + Math.sin(v.yaw) * 10, 0.4, v.z + Math.cos(v.yaw) * 10, '#ffffff', 3, 9, 1.8, 0.8, 12);
      } else if (v.kind === EK.shell) {
        o.position.set(v.x, Math.min(0, v.t * 5 - 14) + 2.6 + Math.sin(this.time * 0.8) * 0.4, v.z);
        o.rotation.set(v.st === 1 ? Math.sin(this.time * 20) * 0.03 - 0.12 : 0, v.yaw, Math.sin(this.time * 0.6) * 0.03, 'YXZ');
        const head = o.getObjectByName('head');
        if (head) head.position.y = 2.4 + Math.sin(this.time) * 0.5;
        o.children.forEach((c, n) => { if (c.name === 'flip') c.rotation.z = Math.sin(this.time * 1.4 + n) * 0.25; });
      } else if (v.kind === EK.maw) {
        o.position.set(v.x, 0, v.z);
        for (let n = 0; n < 3; n++) { const w = o.getObjectByName(`swirl${n}`); if (w) w.rotation.y = this.time * (0.7 + n * 0.5); }
        const eye = o.getObjectByName('eye'), lid = o.getObjectByName('lid'), lid2 = o.getObjectByName('lid2');
        if (eye && lid && lid2) { eye.rotation.y = v.yaw; const k2 = v.st === 1 ? 1 : 0; lid.rotation.x += (-k2 * 1.1 - lid.rotation.x) * Math.min(1, dt * 6); lid2.rotation.x += (k2 * 0.7 - lid2.rotation.x) * Math.min(1, dt * 6); }
      } else if (v.kind === EK.leviathan && v.parts) {
        o.position.set(v.x, v.y, v.z);
        o.rotation.y = v.yaw;
        v.parts.jaw.rotation.x = 0.25 + Math.sin(this.time * 0.8) * 0.15;
        v.parts.lampMat.color.setHSL(v.st === 9 ? 0.12 : 0.42, 1, 0.55 + Math.sin(this.time * 3) * 0.1);
        v.parts.lamp.color.copy(v.parts.lampMat.color);
      }
    }
  }

  /** The world position of the boss's weak spot, for the HUD. */
  bossLantern(): THREE.Vector3 | null {
    for (const v of this.enemies.values()) if (v.kind === EK.leviathan && !v.dying) { const p = lanternPos(v); return new THREE.Vector3(p[0], p[1], p[2]); }
    return null;
  }

  enemyList() { return [...this.enemies.values()].filter((v) => !v.dying); }

  // ---------- floating things ----------
  private floats = new Map<number, THREE.Group>();
  setFloats(fl: number[]) {
    const seen = new Set<number>();
    for (let i = 0; i < fl.length; i += FL) {
      const id = fl[i], kind = fl[i + 1], x = fl[i + 2] / 100, z = fl[i + 3] / 100;
      seen.add(id);
      let g = this.floats.get(id);
      if (!g) { g = buildFloat(kind); g.rotation.y = fl[i + 4] / 100; this.floats.set(id, g); this.scene.add(g); }
      const w = waveH(x, z, this.time);
      if (kind === 2) { g.position.set(x, 0.4, z); g.children.forEach((c, n) => { const u = (n / 5 + this.time * 0.5) % 1; c.position.z = (u - 0.5) * 36; ((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = Math.sin(u * Math.PI); }); }
      else { g.position.set(x, w + 0.4, z); g.rotation.x = Math.sin(this.time * 1.2 + id) * 0.2; }
    }
    for (const [id, g] of this.floats) if (!seen.has(id)) { g.removeFromParent(); this.floats.delete(id); }
  }

  setBalls(pr: number[]) {
    let nb = 0, nf = 0;
    for (let i = 0; i < pr.length; i += PR) {
      const kind = pr[i], x = pr[i + 1] / 100, y = pr[i + 2] / 100, z = pr[i + 3] / 100;
      if (kind === 2) {
        let f = this.firePool[nf];
        if (!f) {
          f = new THREE.Group();
          f.add(new THREE.Mesh(new THREE.SphereGeometry(0.9, 12, 10), glow('#5affb0', 1.8)));
          const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDot('#8affd0'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
          s.scale.setScalar(5); f.add(s);
          this.firePool.push(f); this.scene.add(f);
        }
        f.visible = true; f.position.set(x, y, z); nf++;
      } else {
        let b = this.ballPool[nb];
        if (!b) { b = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), new THREE.MeshBasicMaterial({ toneMapped: false })); this.ballPool.push(b); this.scene.add(b); }
        (b.material as THREE.MeshBasicMaterial).color.set(kind === 0 ? '#222222' : kind === -1 ? '#b8c4d8' : kind === -2 ? '#ff7a2a' : kind === 3 ? '#a89a88' : '#3a8a6a');
        b.scale.setScalar(kind === 3 ? 4 : kind < 0 ? 1.6 : 1);
        if (kind === -2 && Math.random() < 0.4) this.burst(x, y, z, '#ff9a40', 1, 1, 1, 0.35, 0, true);
        b.visible = true; b.position.set(x, y, z); nb++;
      }
    }
    for (let i = nb; i < this.ballPool.length; i++) this.ballPool[i].visible = false;
    for (let i = nf; i < this.firePool.length; i++) this.firePool[i].visible = false;
  }

  setRacers(rc: number[], dt: number) {
    const n = rc.length / 3;
    while (this.racers.length < n) {
      const g = new THREE.Group();
      const rig = buildSailor(randomCharacter(), { cutlass: false });
      rig.hips.position.y = 0.75;
      g.add(barrelBoat(), rig.root);
      g.userData.rig = rig;
      this.scene.add(g);
      this.racers.push(g);
    }
    while (this.racers.length > n) this.racers.pop()!.removeFromParent();
    for (let i = 0; i < n; i++) {
      const g = this.racers[i], x = rc[i * 3] / 100, z = rc[i * 3 + 1] / 100, yaw = rc[i * 3 + 2] / 100;
      g.position.lerp(new THREE.Vector3(x, waveH(x, z, this.time) + 0.1, z), Math.min(1, dt * 10));
      g.rotation.y = lerpAngle(g.rotation.y, yaw, Math.min(1, dt * 10));
      const rig = g.userData.rig as Rig;
      rig.arm[0].rotation.set(-1.2 + Math.sin(this.time * 8 + i) * 0.4, 0, 0.5); rig.arm[1].rotation.set(-1.2 - Math.sin(this.time * 8 + i) * 0.4, 0, -0.5);
    }
  }

  // ---------- the world's state ----------
  setWorldState(s: { door: boolean; rings: number[]; chests: number[]; courage: boolean; boss: boolean; finale: boolean; drops: number[]; nextGate: number; hostTime: number }) {
    const w = this.world;
    s.rings.forEach((r, i) => { const want = (r / 6) * Math.PI * 2; w.rings[i].rotation.z += (want - w.rings[i].rotation.z) * 0.15; });
    if (s.door && this.doorOpenT < 0) this.doorOpenT = 0;
    if (!s.door) { this.doorOpenT = -1; w.door.position.y = TEMPLE.floor + 4.6; }
    w.pedestalPearl.visible = !s.courage;
    w.chests.forEach((c, i) => { c.lid.rotation.x += ((s.chests.includes(i) ? -1.9 : 0) - c.lid.rotation.x) * 0.1; });
    const rings = (s.boss ? 1 : 0) + (s.finale ? 2 : 0);
    if (rings !== this.lighthouseRings) {
      this.lighthouseRings = rings;
      w.lighthouse.clear();
      w.lighthouse.add(buildLighthouse(rings));
    }
    this.dropPearl.visible = s.drops.length > 0;
    if (s.drops.length) this.dropPearl.position.set(s.drops[0], 1.6 + Math.sin(this.time * 2) * 0.3, s.drops[1]);
    this.nextGate = s.nextGate;
    for (let i = 0; i < LOGS; i++) { const l = logAt(i, s.hostTime); w.logs[i].position.set(l.x, waveH(l.x, l.z, this.time) * 0.8 + 0.2, l.z); w.logs[i].rotation.set(0, l.a, Math.sin(this.time + i) * 0.1); }
  }

  // ---------- effects ----------
  private sprite(map: THREE.Texture) {
    let s = this.spritePool.pop();
    if (!s) { s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false })); s.userData.pool = true; }
    s.material.map = map; s.material.opacity = 1; s.material.color.set('#fff'); s.material.blending = THREE.NormalBlending; s.material.needsUpdate = true;
    s.visible = true;
    this.scene.add(s);
    return s;
  }
  private burst(x: number, y: number, z: number, color: string, n: number, speed: number, size: number, life: number, g = 9, add = false) {
    if (this.phone) n = Math.ceil(n * 0.6);
    for (let i = 0; i < n; i++) {
      const s = this.sprite(softDot(color));
      if (add) s.material.blending = THREE.AdditiveBlending;
      s.position.set(x, y, z);
      s.scale.setScalar(size * (0.6 + Math.random() * 0.8));
      const a = Math.random() * Math.PI * 2, u = Math.random() * 2 - 1, r = Math.sqrt(1 - u * u);
      const sp = speed * (0.4 + Math.random() * 0.6);
      this.parts.push({ s, vx: Math.cos(a) * r * sp, vy: Math.abs(u) * sp + speed * 0.3, vz: Math.sin(a) * r * sp, g, life: life * (0.6 + Math.random() * 0.6), max: life, grow: 0, fade: true });
    }
  }
  text(x: number, y: number, z: number, t: string, color = '#ffffff') {
    const tag = nameTag(t, color);
    tag.position.set(x, y, z);
    tag.scale.multiplyScalar(0.9);
    this.scene.add(tag);
    this.parts.push({ s: tag, vx: 0, vy: 1.5, vz: 0, g: 0, life: 1.2, max: 1.2, grow: 0, fade: true });
  }

  fx(k: string, x: number, y: number, z: number, n = 0) {
    switch (k) {
      case 'cannon': this.burst(x, y, z, '#e8e8e8', 14, 4, 1.6, 1.2, -1); this.burst(x, y, z, '#ffb040', 6, 8, 1, 0.25, 0, true); this.flash = Math.max(this.flash, 0.15); break;
      case 'gcannon': this.burst(x, y, z, '#5affb0', 12, 5, 1.6, 0.8, -1, true); break;
      case 'splash': this.burst(x, 0.2, z, '#ffffff', 16, 7, 0.8, 0.9, 12); break;
      case 'dig': this.burst(x, y + 0.2, z, '#a87a4a', 7, 4, 0.35, 0.7, 12); break;
      case 'splashbig': this.burst(x, 0.2, z, '#ffffff', 40, 12, 1.4, 1.4, 12); break;
      case 'boom': case 'shiphit': this.burst(x, y, z, '#ff9a40', 14, 7, 1.4, 0.5, 0, true); this.burst(x, y, z, '#555555', 12, 3, 2, 1.6, -1); this.burst(x, y, z, '#a87a4a', 10, 9, 0.4, 1, 14); break;
      case 'rock': this.burst(x, y, z, '#a89a88', 12, 6, 0.6, 0.8, 12); break;
      case 'hit': this.burst(x, y, z, '#ffffff', 6, 5, 0.6, 0.4, 0, true); if (n) this.text(x, y + 1, z, `${n}`); break;
      case 'ko': this.burst(x, y + 0.5, z, '#ffe080', 14, 5, 0.6, 0.8, 4, true); if (n) this.text(x, y + 1.6, z, `+${n} 🪙`, '#ffd36a'); break;
      case 'sink': this.burst(x, 2, z, '#5affb0', 40, 8, 2, 2, 2, true); if (n) this.text(x, 12, z, `+${n} 🪙`, '#ffd36a'); break;
      case 'ghostrise': this.burst(x, 1, z, '#5affb0', 30, 6, 2.4, 2, -1, true); break;
      case 'ghostfire': this.burst(x, y, z, '#5affb0', 20, 8, 2, 0.8, 0, true); break;
      case 'chest': this.burst(x, y + 1, z, '#ffd36a', 26, 6, 0.6, 1.2, 6, true); this.text(x, y + 2.2, z, `+${n} 🪙`, '#ffd36a'); break;
      case 'pearl': this.burst(x, y, z, PEARLS[n]?.color ?? '#fff', 60, 10, 1, 2, 0, true); this.flash = 0.5; break;
      case 'ring': this.burst(x, y + 2.2, z, '#7fe8ff', 10, 3, 0.5, 0.8, 0, true); break;
      case 'door': this.burst(x, y + 4, z, '#7fe8ff', 60, 6, 1, 2, -1, true); break;
      case 'fixed': this.burst(x, y + 0.5, z, '#8aff8a', 12, 3, 0.5, 0.7, 0, true); break;
      case 'bite': case 'pinch': this.burst(x, y + 0.3, z, '#ffffff', 6, 3, 0.5, 0.4, 0); break;
      case 'slam': this.burst(x, 1, z, '#ffffff', 50, 14, 1.6, 1.4, 14); this.flash = 0.2; break;
      case 'bossrise': this.burst(x, 2, z, '#ffffff', 80, 18, 3, 2.5, 10); this.flash = 0.6; break;
      case 'bossdown': this.burst(x, y + 8, z, '#ffe080', 120, 16, 2.5, 3, 0, true); this.flash = 1; break;
      case 'weak': this.burst(x, y, z, '#ffe080', 20, 8, 1, 0.6, 0, true); break;
      case 'down': this.burst(x, y + 1, z, '#ffffff', 10, 3, 0.5, 0.8, -1); break;
      case 'catch': this.burst(x, y, z, '#bfefff', 16, 5, 0.5, 0.8, 10); break;
      case 'shipsink': this.burst(x, 1, z, '#ffffff', 60, 10, 2, 2, 8); break;
      case 'burst': this.burst(x, y, z, '#ff7ad8', 22, 13, 1.6, 0.5, 0, true); break;
      case 'burn': this.burst(x, y, z, '#ff8a3a', 8, 4, 1.8, 0.8, -2, true); break;
      case 'guard': this.burst(x, y, z, '#8ad8ff', 34, 12, 1.4, 0.7, 0, true); this.text(x, y + 6, z, 'Blocked!', '#8ad8ff'); break;
      case 'duck': this.burst(x, y, z, '#ffe04a', 26, 10, 1.3, 0.8, 8, true); this.text(x, y + 6, z, 'QUACK!', '#ffe04a'); break;
      case 'clank': this.burst(x, y, z, '#ffffff', 8, 9, 0.5, 0.35, 6, true); this.text(x, y + 2, z, 'Clank!', '#c8d0d8'); break;
      case 'gust': this.burst(x, 2, z, '#c8fff4', 30, 12, 1.2, 0.9, 0, true); break;
      case 'growl': this.burst(x, 1, z, '#ffffff', 26, 9, 1.8, 1, 10); break;
      case 'dizzy': this.burst(x, y + 2, z, '#ffe25a', 20, 8, 1, 1, 0, true); this.text(x, y + 9, z, 'Dizzy! Fire!', '#ffe25a'); break;
      case 'eye': this.burst(x, y, z, '#ff7ad8', 24, 10, 1.4, 0.8, 0, true); this.text(x, y + 9, z, 'The eye is open!', '#ffb0e8'); break;
      case 'firework': {
        const c = ['#ff5a7a', '#ffd23f', '#7fe8ff', '#b28dff', '#8aff8a'][Math.floor(Math.random() * 5)];
        this.burst(x, y, z, c, 50, 14, 0.9, 1.6, 4, true);
        break;
      }
    }
  }

  // ---------- the frame ----------
  frame(dt: number, cam: { pos: THREE.Vector3; look: THREE.Vector3; fov?: number }, env: Env) {
    this.time = env.t;
    const c = this.camera;
    c.position.copy(cam.pos);
    c.lookAt(cam.look);
    for (let i = this.tags.length - 1; i >= 0; i--) {
      const tg = this.tags[i];
      let top: THREE.Object3D = tg;
      while (top.parent) top = top.parent;
      if (top !== this.scene) { this.tags.splice(i, 1); continue; }
      tg.visible = tg.getWorldPosition(tmpTag).distanceTo(c.position) > 5;
    }
    const fov = cam.fov ?? 62;
    if (Math.abs(c.fov - fov) > 0.1) { c.fov += (fov - c.fov) * Math.min(1, dt * 8); c.updateProjectionMatrix(); }
    // the sky by time of day
    let a: (typeof SKIES)[number] = SKIES[0], b: (typeof SKIES)[number] = SKIES[1];
    for (let i = 0; i < SKIES.length - 1; i++) if (env.tod >= SKIES[i][0] && env.tod <= SKIES[i + 1][0]) { a = SKIES[i]; b = SKIES[i + 1]; break; }
    const k = (env.tod - a[0]) / Math.max(0.0001, b[0] - a[0]);
    const mix = (x: string, y: string) => new THREE.Color(x).lerp(new THREE.Color(y), k);
    const top = mix(a[1], b[1]), hor = mix(a[2], b[2]), sunC = mix(a[3], b[3]), fogC = mix(a[6], b[6]);
    let sunP = a[4] + (b[4] - a[4]) * k, hemiP = a[5] + (b[5] - a[5]) * k;
    const night = 1 - Math.min(1, Math.max(0, (sunP - 0.75) / 0.6));
    // storm and fog
    const st = env.storm, fg = env.fog;
    const stormTop = new THREE.Color('#142624'), stormHor = new THREE.Color('#2a4a42'), stormFog = new THREE.Color('#233a36');
    top.lerp(stormTop, st * 0.9); hor.lerp(stormHor, st * 0.9); fogC.lerp(stormFog, st * 0.85);
    const greyFog = new THREE.Color('#8a949a').multiplyScalar(0.4 + 0.6 * (1 - night));
    fogC.lerp(greyFog, fg * 0.85); hor.lerp(greyFog, fg * 0.7);
    sunP *= 1 - st * 0.7 - fg * 0.4;
    this.flash = Math.max(0, this.flash - dt * 2.5);
    if (st > 0.55 && Math.random() < dt * 0.25 * st) this.flash = 1;
    hemiP += this.flash * 2.5;
    // sun direction: around the sky over the day (the moon at night, from the other side)
    const ang = (env.tod - 0.25) * Math.PI * 2;
    const sunDir = new THREE.Vector3(Math.cos(ang) * 0.8, Math.sin(ang), 0.45).normalize();
    const lightDir = sunDir.y > 0.05 ? sunDir.clone() : new THREE.Vector3(-sunDir.x, Math.abs(sunDir.y) + 0.35, 0.4).normalize();
    this.skyU.uTop.value.copy(top); this.skyU.uHorizon.value.copy(hor); this.skyU.uSunCol.value.copy(sunC).multiplyScalar(sunDir.y > -0.05 ? 1 - st : 0);
    this.skyU.uSunDir.value.copy(sunDir); this.skyU.uNight.value = night * (1 - st) * (1 - fg);
    this.sky.position.copy(c.position);
    this.sun.color.copy(sunC);
    this.sun.intensity = sunP;
    const focus = cam.look;
    this.sun.position.copy(focus).addScaledVector(lightDir, 120);
    this.sun.target.position.copy(focus);
    this.hemi.intensity = hemiP;
    this.hemi.color.copy(hor).lerp(new THREE.Color('#ffffff'), 0.5);
    this.ship.lamp!.intensity = night * 40;
    // underwater
    if (env.under) {
      this.fog.color.set('#0e5a78').lerp(new THREE.Color('#06243a'), night * 0.7);
      this.fog.density = 0.032;
      this.scene.background = this.fog.color;
      this.sky.visible = false;
    } else {
      this.fog.color.copy(fogC);
      this.fog.density = 0.0014 + st * 0.0045 + fg * 0.011;
      this.sky.visible = true;
      this.scene.background = null;
    }
    // water
    this.waterU.uTime.value = env.t; this.waterU.uStorm.value = st;
    this.waterU.uSky.value.copy(hor); this.waterU.uSunCol.value.copy(sunC).multiplyScalar(sunP / 2.6);
    this.waterU.uSunDir.value.copy(lightDir);
    const dayK = 1 - night * 0.75;
    (this.waterU.uDeep.value as THREE.Color).set('#0b4a78').lerp(new THREE.Color('#163a34'), st * 0.8).lerp(new THREE.Color('#3a4a50'), fg * 0.5).multiplyScalar(dayK);
    (this.waterU.uShallow.value as THREE.Color).set('#3fd8c8').lerp(new THREE.Color('#3a6a5a'), st * 0.7).lerp(new THREE.Color('#7a9a98'), fg * 0.5).multiplyScalar(dayK);
    (this.waterU.uUnder.value as THREE.Color).set('#3ab0d0').multiplyScalar(dayK);
    this.water.position.set(Math.round(c.position.x / 10) * 10, 0, Math.round(c.position.z / 10) * 10);
    // rain
    this.rain.visible = st > 0.15 && !env.under;
    if (this.rain.visible) {
      const p = this.rain.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) { let y = p.getY(i) - dt * 30; if (y < 0) y += 40; p.setY(i, y); }
      p.needsUpdate = true;
      this.rain.position.set(c.position.x, c.position.y - 15, c.position.z);
      (this.rain.material as THREE.PointsMaterial).opacity = 0.6 * st;
    }
    // the temple and its creatures
    const near = (x: number, z: number, r: number) => Math.hypot(c.position.x - x, c.position.z - z) < r;
    const w = this.world;
    if (this.doorOpenT >= 0 && this.doorOpenT < 1) { this.doorOpenT = Math.min(1, this.doorOpenT + dt / 3); w.door.position.y = TEMPLE.floor + 4.6 - this.doorOpenT * 10; }
    if (near(TEMPLE.x, TEMPLE.z, 260)) {
      w.pedestalPearl.position.y = TEMPLE.floor + 1.7 + Math.sin(env.t * 2) * 0.15;
      for (const v of w.vents) {
        const p = v.geometry.attributes.position as THREE.BufferAttribute;
        const y0 = v.userData.y0 as number;
        for (let i = 0; i < p.count; i++) { let y = p.getY(i) + dt * 2.5; if (y > -0.3) y = y0; p.setY(i, y); p.setX(i, (v.userData.x as number) + Math.sin(env.t * 3 + i) * 0.3); }
        p.needsUpdate = true;
      }
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1);
      for (let i = 0; i < 90; i++) {
        const school = i % 3, a = env.t * (0.25 + school * 0.08) + (i / 90) * 6 + school * 2, r = 10 + school * 7 + Math.sin(i) * 2;
        const pos = new THREE.Vector3(TEMPLE.x + Math.cos(a) * r, TEMPLE.floor + 4 + school * 3 + Math.sin(i * 1.7) * 1.5, TEMPLE.z + Math.sin(a) * r);
        q.setFromEuler(new THREE.Euler(0, -a, 0));
        m.compose(pos, q, sc);
        w.fish.setMatrixAt(i, m);
      }
      w.fish.instanceMatrix.needsUpdate = true;
      for (const j of w.jellies.children) j.position.y += Math.sin(env.t * 1.2 + (j.userData.phase as number)) * dt * 0.4;
      for (let i = 0; i < w.seaweed.length; i++) w.seaweed[i].rotation.z = Math.sin(env.t * 1.3 + i) * 0.15;
      // Shellby the turtle swims slow circles, and stops to talk when someone is close
      const target = this.turtleHold > 0 ? this.turtlePos.clone() : new THREE.Vector3(TEMPLE.x + Math.cos(env.t * 0.06) * 15, TEMPLE.floor + 7 + Math.sin(env.t * 0.3), TEMPLE.z + 4 + Math.sin(env.t * 0.06) * 15);
      this.turtleHold = Math.max(0, this.turtleHold - dt);
      const prev = this.turtlePos.clone();
      this.turtlePos.lerp(target, Math.min(1, dt * 0.8));
      const tt = w.turtle;
      tt.position.copy(this.turtlePos);
      const mv = this.turtlePos.clone().sub(prev);
      if (mv.lengthSq() > 1e-6) tt.rotation.y = lerpAngle(tt.rotation.y, Math.atan2(mv.x, mv.z), Math.min(1, dt * 2));
      tt.children.forEach((ch) => { if (ch.name.startsWith('flip')) ch.rotation.z = Math.sin(env.t * 2 + (ch.name.endsWith('f') ? 0 : 1)) * 0.4 * (ch.name.includes('-') ? -1 : 1); });
    }
    // gates: the next one for me glows
    w.gates.forEach((g, i) => { g.scale.setScalar(i === this.nextGate ? 1.15 + Math.sin(env.t * 6) * 0.08 : 1); });
    for (const b of w.g.children) if (b.userData.buoy) b.position.y = waveH(b.position.x, b.position.z, env.t) - 0.1;
    // people around the world
    for (const n of this.npcRigs) {
      if (!near(n.x, n.z, 220)) { n.rig.root.visible = false; continue; }
      n.rig.root.visible = true;
      animate(n.rig, env.t, 0, 0, {});
      if (n.cheer && Math.sin(env.t * 1.5 + n.phase * 3) > 0.7) {
        n.rig.root.position.y = n.y + Math.abs(Math.sin(env.t * 8 + n.phase)) * 0.25;
        n.rig.arm[0].rotation.set(-2.8, 0, 0.3); n.rig.arm[1].rotation.set(-2.8, 0, -0.3);
      } else n.rig.root.position.y = n.y;
    }
    animate(this.bram, env.t, 0, 0, {});
    this.bram.arm[1].rotation.set(-0.5, 0, -0.2);
    // fireworks over the Raft Market at night
    if (night > 0.6 && near(PLACES.market.x, PLACES.market.z, 500)) {
      this.fireworkT -= dt;
      if (this.fireworkT <= 0) { this.fireworkT = 0.8 + Math.random() * 1.8; const [fx, fy, fz] = w.fireworksAt; this.fx('firework', fx + (Math.random() - 0.5) * 40, fy + Math.random() * 15, fz + (Math.random() - 0.5) * 40); }
    }
    // particles
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.life -= dt;
      if (p.life <= 0) {
        p.s.removeFromParent();
        if (p.s.userData.pool) this.spritePool.push(p.s); else { p.s.material.map?.dispose(); p.s.material.dispose(); }
        this.parts.splice(i, 1);
        continue;
      }
      p.vy -= p.g * dt;
      p.s.position.x += p.vx * dt; p.s.position.y += p.vy * dt; p.s.position.z += p.vz * dt;
      if (p.fade) p.s.material.opacity = Math.min(1, p.life / (p.max * 0.5));
    }
    this.outline.render(this.scene, c);
  }

  /** A screen position (0..1) for a world point, or null behind the camera. */
  toScreen(p: THREE.Vector3): { x: number; y: number } | null {
    const v = p.clone().project(this.camera);
    if (v.z > 1) return null;
    return { x: (v.x + 1) / 2, y: (1 - v.y) / 2 };
  }

  holdTurtle() { this.turtleHold = 2; }

  private aimLine: THREE.Points | null = null;
  /** The dotted arc a cannonball will fly. */
  setAim(pts: THREE.Vector3[] | null) {
    if (!pts || !pts.length) { if (this.aimLine) this.aimLine.visible = false; return; }
    if (!this.aimLine) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(40 * 3), 3));
      this.aimLine = new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffd36a', size: 0.5, map: softDot('#ffffff'), transparent: true, depthWrite: false }));
      this.aimLine.frustumCulled = false;
      this.scene.add(this.aimLine);
    }
    const a = this.aimLine.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < 40; i++) { const p = pts[Math.min(i, pts.length - 1)]; a.setXYZ(i, p.x, p.y, p.z); }
    a.needsUpdate = true;
    this.aimLine.visible = true;
  }

  private bobber: THREE.Mesh | null = null;
  private line: THREE.Line | null = null;
  /** The fishing bobber and its line. */
  setBobber(p: THREE.Vector3 | null, from: THREE.Vector3 | null) {
    if (!this.bobber) {
      this.bobber = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshToonMaterial({ color: '#e0443c' }));
      this.bobber.add(new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshToonMaterial({ color: '#ffffff' })));
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
      this.line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: '#eeeeee', transparent: true, opacity: 0.7 }));
      this.line.frustumCulled = false;
      this.scene.add(this.bobber, this.line);
    }
    this.bobber.visible = !!p; this.line!.visible = !!p && !!from;
    if (!p) return;
    this.bobber.position.copy(p);
    if (from) { const a = this.line!.geometry.attributes.position as THREE.BufferAttribute; a.setXYZ(0, from.x, from.y, from.z); a.setXYZ(1, p.x, p.y, p.z); a.needsUpdate = true; }
  }

  dispose() {
    this.renderer.dispose();
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh) { o.geometry.dispose(); }
    });
  }
}


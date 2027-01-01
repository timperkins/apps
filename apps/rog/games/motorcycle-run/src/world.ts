// Builds everything you see around the bike: sky, water, cliffs, road, loops, tubes, hills and trees.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { bar, dispose, loft, mat, mesh, type V3 } from './shapes';
import { noise3, surface, type Kind } from './surfaces';
import type { Prop, Theme } from './themes';
import { ROAD, SEABED, STEP, TUBE_R, type Pt, type Style, type Track, type Zone } from './track';

const C = (c: string) => new THREE.Color(c);
/** Steady random numbers, so a map looks the same every time. */
export function dice(seed: number) { let s = seed * 48271 + 11; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

function grid(cols: number, rows: number, at: (i: number, j: number) => { p: V3; c: THREE.Color; uv: [number, number] }): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const v = at(i, j);
    pos.push(...v.p);
    col.push(v.c.r, v.c.g, v.c.b);
    uv.push(...v.uv);
    if (i < cols && j < rows) {
      const a = j * (cols + 1) + i;
      idx.push(a, a + 1, a + cols + 1, a + 1, a + cols + 2, a + cols + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const painted = (kind: Kind, o: Partial<THREE.MeshPhysicalMaterialParameters> = {}, repeat = 1) => mat('#ffffff', kind, { vertexColors: true, ...o }, repeat);

export class Sky {
  readonly dome: THREE.Mesh;
  private m: THREE.ShaderMaterial;
  constructor(t: Theme) {
    this.m = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        top: { value: C(t.sky[0]) }, low: { value: C(t.sky[1]) }, fog: { value: C(t.fog) }, sunC: { value: C(t.light) },
        sun: { value: new THREE.Vector3(...t.sun).normalize() }, glare: { value: new THREE.Vector3(0.55, 0.32, -0.75).normalize() },
        cloud: { value: t.clouds }, stars: { value: t.stars ? 1 : 0 }, planet: { value: t.planet ? 1 : 0 }, time: { value: 0 }, flash: { value: 0 }, day: { value: t.power / 3.4 },
      },
      vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec3 d; uniform vec3 top,low,fog,sunC,sun,glare; uniform float cloud,stars,planet,time,flash,day;
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5); }
        float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        float fbm(vec2 p){ float a=.5,v=0.; for(int i=0;i<5;i++){ v+=a*n(p); p=p*2.03+7.1; a*=.5; } return v; }
        void main(){
          vec3 v = normalize(d); float y = max(0.,v.y);
          vec3 c = mix(low, top, pow(min(1.,y*1.5),.62));
          c = mix(fog, c, smoothstep(-.02,.2,v.y));
          float s = max(0.,dot(v,glare));
          c += sunC*(pow(s,900.)*14.*day + pow(s,40.)*.35*day + pow(s,6.)*.14*day)*(1.-stars*.8);
          if (stars>0.) { vec2 q = v.xy/(abs(v.z)+.15)*70.; vec2 g=floor(q); float r=h(g); c += step(.985,r)*smoothstep(.45,.0,length(fract(q)-.5))*vec3(1.2)*smoothstep(.02,.3,v.y)*(.5+.5*sin(time*2.+r*99.)*.4+.3); }
          if (planet>0.) { vec3 pd = normalize(vec3(.42,.42,-.8)); float a = acos(dot(v,pd)); if (a<.17){ vec3 u=normalize(cross(pd,vec3(0,1,0))); vec3 w=cross(u,pd); vec2 q=vec2(dot(v,u),dot(v,w))/.17; float z=sqrt(max(0.,1.-dot(q,q))); float f=fbm(q*2.6+3.); vec3 e=mix(vec3(.03,.16,.5),vec3(.12,.34,.1),smoothstep(.5,.56,f)); e=mix(e,vec3(1.),smoothstep(.52,.75,fbm(q*3.4+9.))*.9); c = e*max(.03,dot(vec3(q,z),normalize(vec3(-.6,.4,.6))))*1.8+vec3(.1,.3,.7)*pow(1.-z,3.)*.7; } }
          if (cloud>0.) { vec2 q = v.xz/(y+.13)*.85+vec2(time*.006,0.); float f=fbm(q+fbm(q*1.7)*.6); float k=smoothstep(.95-cloud*.62,1.12-cloud*.45,f+.1);
            float lit = clamp((f-fbm(q+vec2(.12,-.1)))*3.2+.62,.25,1.15);
            vec3 cc = mix(low*.55+top*.25, sunC*(.35+.65*day)+low*.12, lit*.75); c = mix(c, cc, k*smoothstep(.02,.22,v.y)*.92); }
          c += flash*vec3(.5,.6,.8)*(.4+y);
          gl_FragColor = vec4(c,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(900, 40, 24), this.m);
    this.dome.renderOrder = -10;
    this.dome.frustumCulled = false;
  }
  update(t: number, flash: number, cam: THREE.Vector3) {
    this.m.uniforms.time.value = t;
    this.m.uniforms.flash.value = flash;
    this.dome.position.copy(cam);
  }
}

function crackMap(): THREE.Texture {
  const N = 256;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d')!;
  const d = g.createImageData(N, N);
  // cells: bright where two are about as close, which looks like cracks between plates of crust
  const r = dice(5);
  const p = Array.from({ length: 26 }, () => [r() * N, r() * N]);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let a = 1e9;
    let b = 1e9;
    const wx = x + 9 * Math.sin((y / N) * Math.PI * 6);
    const wy = y + 9 * Math.sin((x / N) * Math.PI * 4);
    for (const q of p) {
      let dx = Math.abs(wx - q[0]) % N;
      let dy = Math.abs(wy - q[1]) % N;
      dx = Math.min(dx, N - dx);
      dy = Math.min(dy, N - dy);
      const l = Math.hypot(dx, dy);
      if (l < a) { b = a; a = l; } else if (l < b) b = l;
    }
    const v = Math.max(0.09, 1 - (b - a) / 13) * 255;
    d.data.set([v, v, v, 255], (y * N + x) * 4);
  }
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
let cracks: THREE.Texture | null = null;

/** A flat sheet of water (or lava) that follows the camera. */
export class Liquid {
  readonly mesh: THREE.Mesh;
  private flow = { value: 0 };
  constructor(t: Theme) {
    const size = 1280;
    const tile = t.liquid === 'lava' ? 20 : 16;
    const g = new THREE.PlaneGeometry(size, size, 1, 1).rotateX(-Math.PI / 2);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * size) / tile, (uv.getY(i) * size) / tile);
    let m: THREE.MeshPhysicalMaterial;
    const n = surface('ground').normalMap;
    if (t.liquid === 'lava') {
      cracks ??= crackMap();
      m = new THREE.MeshPhysicalMaterial({ color: '#0c0808', roughness: 0.8, emissive: C(t.water), emissiveIntensity: 2.6, emissiveMap: cracks, normalMap: n });
    } else {
      m = new THREE.MeshPhysicalMaterial({ color: C(t.water), roughness: 0.13, metalness: 0, normalMap: n, normalScale: new THREE.Vector2(0.42, 0.42), envMapIntensity: 1.25, ior: 1.4 });
      m.onBeforeCompile = (s) => {
        s.uniforms.flow = this.flow;
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float flow;').replace('#include <normal_fragment_maps>', `
          vec3 w1 = texture2D(normalMap, vNormalMapUv+vec2(flow,flow*.6)).xyz*2.-1.;
          vec3 w2 = texture2D(normalMap, vNormalMapUv*.37-vec2(flow*.7,-flow*.3)).xyz*2.-1.;
          vec3 w3 = texture2D(normalMap, vNormalMapUv*3.1+vec2(-flow*1.6,flow)).xyz*2.-1.;
          vec3 mapN = normalize(vec3((w1.xy+w2.xy*1.4+w3.xy*.5)*normalScale*smoothstep(500.,20.,length(vViewPosition)), 1.));
          normal = normalize(tbn*mapN);`);
      };
    }
    this.mesh = new THREE.Mesh(g, m);
    // you can see it from below too
    m.side = THREE.DoubleSide;
    this.mesh.receiveShadow = true;
    this.mesh.userData.tile = tile;
  }
  update(t: number, x: number) {
    this.flow.value = t * 0.035;
    const tile = this.mesh.userData.tile as number;
    this.mesh.position.x = Math.round(x / tile) * tile;
    const m = this.mesh.material as THREE.MeshPhysicalMaterial;
    if (m.emissiveMap) m.emissiveIntensity = 2.4 + Math.sin(t * 1.3) * 0.35;
  }
}

interface Run { pts: Pt[]; style: Style }
function runs(track: Track): Run[] {
  const out: Run[] = [];
  for (const s of track.strips) {
    let cur: Run | undefined;
    for (const p of s.pts) {
      const st: Style = p.style === 'ramp' ? 'ground' : p.style;
      if (!cur || cur.style !== st) {
        const next: Run = { pts: cur ? [cur.pts[cur.pts.length - 1]] : [], style: st };
        cur = next;
        out.push(cur);
      }
      cur.pts.push(p);
    }
  }
  return out.filter((r) => r.pts.length > 1);
}
/** Fewer points for drawing than for riding, but always the first and the last. */
function thin(pts: Pt[], by: number) { return pts.filter((_, i) => i % by === 0 || i === pts.length - 1); }

/** A band that follows the road: `side` is how far from the middle, `up` how far above it. */
function ribbon(pts: Pt[], edge: [side: number, up: number][], color: (p: Pt, i: number, j: number) => THREE.Color, tile = 3): THREE.BufferGeometry {
  const g = grid(edge.length - 1, pts.length - 1, (j, i) => {
    const p = pts[i];
    const [side, up] = edge[j];
    const around = edge.slice(0, j + 1).reduce((s, e, k) => s + (k ? Math.hypot(e[0] - edge[k - 1][0], e[1] - edge[k - 1][1]) : 0), 0);
    return { p: [p.x - Math.sin(p.a) * up, p.y + Math.cos(p.a) * up, p.z + side], c: color(p, i, j), uv: [around / tile, (i * STEP * 2) / tile] };
  });
  // edges are listed from the near side to the far side, so the outside is the other way around
  flip(g);
  g.computeVertexNormals();
  return g;
}

export class World {
  readonly group = new THREE.Group();
  readonly sky: Sky;
  readonly liquid: Liquid;
  /** the land behind the track; it only looks right from above */
  hills!: THREE.Mesh;
  private planks: THREE.MeshPhysicalMaterial;
  private steel: THREE.MeshPhysicalMaterial;
  private lamp: THREE.MeshBasicMaterial;

  constructor(readonly track: Track, readonly theme: Theme, seed: number) {
    const t = theme;
    this.sky = new Sky(t);
    this.liquid = new Liquid(t);
    this.group.add(this.sky.dome, this.liquid.mesh);
    this.planks = painted('wood', { roughness: 0.95 }, 1);
    this.steel = mat(t.metal, 'metal', { metalness: 0.75, roughness: 0.75 });
    this.lamp = new THREE.MeshBasicMaterial({ color: C(t.lamp).multiplyScalar(2.4) });
    for (const r of runs(track)) {
      if (r.style === 'ground') this.island(r.pts, seed);
      else if (r.style === 'seabed') this.island(r.pts, seed, true);
      else if (r.style === 'cloud') this.cloud(r.pts);
      else if (r.style === 'rainbow') this.rainbow(r.pts);
      else if (r.style === 'deck') this.deck(r.pts);
      else if (r.style === 'loop') this.loop(r.pts);
      else if (r.style === 'crumble') continue; // it moves, so it's in things.ts
      else this.tube(r.pts);
    }
    this.land(seed);
    this.nature(seed);
    for (const z of track.dives) this.sea(z, seed);
    for (const z of track.skies) this.heaven(z, seed);
    this.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && !o.userData.moves) { o.updateMatrix(); }
    });
  }
  add(g: THREE.BufferGeometry, m: THREE.Material, shadow = true) {
    const o = mesh(g, m, undefined, shadow);
    this.group.add(o);
    return o;
  }

  /** Road on top of a rocky cliff that goes down into the water. */
  private island(all: Pt[], seed: number, sand = false) {
    const t = sand ? { ...this.theme, road: '#d8c48e', side: '#c2ab74', wall: '#5d7f86', wall2: '#9a8f78', wallKind: 'rock' as Kind, bands: false } : this.theme;
    // next to a dive the cliffs go on under the water
    const base = sand ? 24 : this.deepAt(all) ? 20 : 2.5;
    const pts = thin(all, 2);
    const road = C(t.road);
    const side = C(t.side);
    const tmp = new THREE.Color();
    const across = [-4.4, -3.4, -2.5, -1.9, -0.75, -0.35, 0, 0.35, 0.75, 1.9, 2.5, 3.4, 4.4];
    const n = (x: number, z: number, f: number) => noise3(x * f + seed, 3.3, z * f);
    const shoulder = (p: Pt, s: number) => (Math.abs(s) > 2.3 ? (n(p.x, p.z + s, 0.9) - 0.35) * 0.45 * Math.min(1, (Math.abs(s) - 2.3) * 1.4) : 0);
    const last = pts.length - 1;
    const ramp = (p: Pt) => p.style === 'ramp';
    this.add(grid(across.length - 1, last, (j, i) => {
      const p = pts[i];
      const s = across[j];
      const v = n(p.x, p.z + s, 0.5);
      const edge = Math.min(1, Math.max(0, (Math.abs(s) - 1.7 + (v - 0.5) * 1.4) * 1.6));
      // two dark lines where wheels have been
      const rut = Math.abs(Math.abs(s) - 0.35) < 0.1 ? 0.78 : Math.abs(s) < 0.8 ? 0.9 : 1;
      tmp.copy(road).lerp(side, edge).multiplyScalar((0.78 + v * 0.45) * rut);
      return { p: [p.x, p.y + shoulder(p, s), p.z + s], c: tmp, uv: [s / 4, p.x / 4] };
    }), painted(t.wallKind === 'plates' ? 'plates' : 'ground'));

    // cliffs: the same bumps on every side, so the corners meet
    const wall = C(t.wall);
    const wall2 = C(t.wall2);
    const deep = 11;
    const smooth = t.wallKind === 'plates';
    const face = (p: Pt, s: number, k: number, nearEnd: number, end: number): { p: V3; c: THREE.Color; uv: [number, number] } => {
      const top = p.y + shoulder(p, s);
      const depth = (k / deep) ** 1.3 * (top + base);
      const y = top - depth;
      const z = p.z + s;
      const grow = Math.min(1, depth / 1.6);
      const out = smooth ? 0 : grow * (noise3(p.x * 0.35 + seed, y * 0.45, z * 0.35) * 2.6 + noise3(p.x * 1.1, y * 1.3 + seed, z * 1.1) * 0.9 - 1.1) + depth * 0.1;
      const sideways = Math.max(0, 1 - (4.4 - Math.abs(s)) / 2);
      const band = t.bands ? noise3(2, y * 0.75 + noise3(p.x * 0.05, 1, z * 0.05) * 2, 4) : noise3(p.x * 0.3, y * 0.6, z * 0.3 + seed);
      const c = new THREE.Color().copy(wall).lerp(wall2, smooth ? band * 0.4 : THREE.MathUtils.smoothstep(band, 0.36, 0.58));
      if (!smooth && depth < 0.5) c.lerp(side, 0.8);
      c.multiplyScalar(y < 0.7 && !sand ? 0.5 : 0.8 + noise3(p.x, y, z) * 0.35);
      return { p: [p.x + end * out * nearEnd, y, z + Math.sign(s) * out * sideways], c, uv: [(p.x + z) / 5, y / 5] };
    };
    const walls: THREE.BufferGeometry[] = [];
    for (const s of [4.4, -4.4]) {
      const g = grid(last, deep, (i, k) => {
        const p = pts[i];
        const a = p.x - pts[0].x;
        const b = pts[last].x - p.x;
        const near = Math.max(0, 1 - Math.min(a, b) / 2);
        return face(p, s, k, near, a < b ? -1 : 1);
      });
      if (s > 0) flip(g);
      walls.push(g);
    }
    for (const [i, end] of [[0, -1], [last, 1]] as const) {
      const g = grid(across.length - 1, deep, (j, k) => face(pts[i], across[j], k, 1, end));
      if (end < 0) flip(g);
      walls.push(g);
    }
    walls.forEach((g) => g.computeVertexNormals());
    this.add(mergeGeometries(walls), painted(t.wallKind, { roughness: 1 }, smooth ? 0.7 : 1));

    // wooden ramps with a striped lip
    const wood = C('#a9753f');
    let part: Pt[] = [];
    const flush = () => {
      if (part.length > 2) {
        const w = ROAD / 2 - 0.1;
        const at = (p: Pt, i: number) => tmp.copy(wood).multiplyScalar(i % 3 === 0 ? 0.55 : 0.85 + n(p.x * 3, 1, 1) * 0.4);
        this.add(ribbon(part, [[w, -0.3], [w, 0.03], [0.5, 0.03], [-0.5, 0.03], [-w, 0.03], [-w, -0.3]], at, 2), this.planks);
        const e = part[part.length - 1];
        for (let k = 0; k < 8; k++) {
          const b = this.add(new THREE.BoxGeometry(0.16, 0.12, (w * 2) / 8), mat(k % 2 ? '#f2f2ee' : '#c71f16', null, { roughness: 0.5 }));
          b.position.set(e.x - Math.cos(e.a) * 0.06, e.y, e.z - w + ((k + 0.5) * w * 2) / 8);
          b.rotation.z = e.a;
        }
        for (const s of [w + 0.12, -w - 0.12]) for (const p of thin(part, 6)) this.add(bar([p.x, p.y - 1, p.z + s], [p.x, p.y + 0.35, p.z + s], 0.07, 0.07, 8), this.steel);
      }
      part = [];
    };
    for (const p of pts) if (ramp(p)) part.push(p); else flush();
    flush();
  }

  private deepAt(all: Pt[]) { return this.track.dives.some((z) => all[all.length - 1].x > z.x0 - 45 && all[0].x < z.x1 + 45); }
  private legs(p: Pt, w: number, drop = 0.3) {
    // nothing could hold up a road in the sky
    if (p.y > 27) return;
    for (const s of [w, -w]) this.add(bar([p.x, this.deepAt([p]) ? SEABED - 2 : -2, p.z + s * 1.25], [p.x, p.y - drop, p.z + s], 0.16, 0.12, 10), this.steel);
    this.add(bar([p.x, p.y - drop, p.z - w], [p.x, p.y - drop, p.z + w], 0.1), this.steel);
  }
  private deck(all: Pt[]) {
    const pts = thin(all, 1);
    const wood = C('#8f6540');
    const tmp = new THREE.Color();
    const w = ROAD / 2;
    this.add(ribbon(pts, [[w, -0.22], [w, 0], [0.7, 0], [-0.7, 0], [-w, 0], [-w, -0.22], [w, -0.22]], (p, i) => tmp.copy(wood).multiplyScalar(i % 2 ? 0.45 : 0.75 + noise3(p.x * 4, 2, 2) * 0.6), 2), this.planks);
    for (const s of [w - 0.1, -w + 0.1]) this.add(ribbon(thin(all, 8), [[s + 0.12, -0.5], [s + 0.12, -0.2], [s - 0.12, -0.2], [s - 0.12, -0.5], [s + 0.12, -0.5]], () => tmp.set('#ffffff')), this.steel);
    for (let i = 4; i < all.length; i += 28) this.legs(all[i], w);
  }

  /** A bouncy cloud, flat on top. */
  private cloud(all: Pt[]) {
    const r = dice(Math.round(all[0].x) + 5);
    const white = new THREE.MeshPhysicalMaterial({ color: '#c6cfde', roughness: 1, envMapIntensity: 0.6, fog: false });
    const n = Math.ceil(all.length / 3);
    const im = new THREE.InstancedMesh(puff(), white, n * 3);
    const o = new THREE.Object3D();
    for (let i = 0; i < n * 3; i++) {
      const p = all[Math.min(all.length - 1, Math.floor(i / 3) * 3)];
      const row = (i % 3) - 1;
      const s = 1.3 + r() * 0.8;
      // the tops line up with the road
      o.scale.set(s * 1.25, s * 0.75, s * 1.1);
      o.position.set(p.x + (r() - 0.5) * 1.2, p.y - s * 0.75 + (row ? 0.25 : 0.04), p.z + row * 1.75);
      o.updateMatrix();
      im.setMatrixAt(i, o.matrix);
    }
    im.castShadow = im.receiveShadow = true;
    im.computeBoundingSphere();
    this.group.add(im);
  }
  private rainbow(all: Pt[]) {
    const pts = thin(all, 2);
    const w = ROAD / 2;
    const bands = ['#ff3b30', '#ff8a1e', '#ffd91f', '#3ecf4a', '#25b7e8', '#3a5cf0', '#9a45e0'].map(C);
    for (const [i, c] of bands.entries()) {
      const a = w - (i * ROAD) / 7;
      const b = a - ROAD / 7;
      this.add(ribbon(pts, [[a, -0.2], [a, 0], [b, 0], [b, -0.2], [a, -0.2]], () => new THREE.Color('#ffffff')), new THREE.MeshPhysicalMaterial({ color: c, emissive: c, emissiveIntensity: 0.35, roughness: 0.25, clearcoat: 1, side: THREE.DoubleSide }));
    }
  }
  /** Clouds all around the road in the sky. */
  private heaven(z: Zone, seed: number) {
    const r = dice(seed + 31);
    const n = Math.round((z.x1 - z.x0) / 3.4);
    const im = new THREE.InstancedMesh(puff(), new THREE.MeshPhysicalMaterial({ color: '#b7c2d4', roughness: 1, envMapIntensity: 0.6, fog: false }), n * 4);
    const o = new THREE.Object3D();
    for (let i = 0; i < n; i++) {
      const x = z.x0 - 20 + r() * (z.x1 - z.x0 + 50);
      // most of them make a floor of clouds that hides the ground, a few float higher up
      const low = i % 5 !== 0;
      const side = low ? -12 - r() * 75 : -18 - r() * 50;
      const y = low ? z.y - 11 + side * 0.05 + r() * 2 : z.y + 1 + r() * 16;
      const big = low ? 5 + r() * 4 : 1.8 + r() * 2.2;
      for (let k = 0; k < 4; k++) {
        const s = big * (k ? 0.45 + r() * 0.4 : 1);
        o.scale.set(s * 1.4, s * 0.8, s);
        o.position.set(x + (k ? (r() - 0.5) * big * 4.2 : 0), y - (k ? r() * 0.5 : 0) * big, side + (k ? (r() - 0.5) * big * 1.5 : 0));
        o.rotation.y = r() * 6.28;
        o.updateMatrix();
        im.setMatrixAt(i * 4 + k, o.matrix);
      }
    }
    im.computeBoundingSphere();
    this.group.add(im);
  }
  /** The sea floor: sand, corals and swaying weed. */
  private sea(z: Zone, seed: number) {
    const r = dice(seed + 17);
    const long = z.x1 - z.x0 + 160;
    const floor = (x: number, q: number) => SEABED - 7 + noise3(x * 0.06, 3, q * 0.06 + seed) * 4 + Math.max(0, -q - 12) * 0.18 - (q > 4 ? (q - 4) * 0.25 : 0);
    const a = C('#cbb684');
    const b = C('#4f8a86');
    const cols = Math.round(long / 4);
    const m = this.add(grid(cols, 22, (i, j) => {
      const x = z.x0 - 80 + (long * i) / cols;
      const q = 26 - (j / 22) * 110;
      const c = a.clone().lerp(b, Math.min(1, noise3(x * 0.1, 5, q * 0.1) * 1.1));
      return { p: [x, floor(x, q), q], c, uv: [x / 9, q / 9] };
    }), painted('ground', { roughness: 1 }), false);
    m.receiveShadow = true;
    const coral = ['#ff5d73', '#ff9d3c', '#c95ce0', '#ffd24a', '#4fd6c0'];
    const branch: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 9; i++) { const t = i * 2.4; const k = 0.5 + (i % 3) * 0.3; branch.push(bar([0, 0, 0], [Math.cos(t) * k, 1.1 + (i % 4) * 0.35, Math.sin(t) * k], 0.14, 0.07, 7), new THREE.SphereGeometry(0.11, 8, 6).translate(Math.cos(t) * k, 1.1 + (i % 4) * 0.35, Math.sin(t) * k)); }
    const tree = mergeGeometries(branch.map((g) => g.index ? g.toNonIndexed() : g));
    const weed = new THREE.PlaneGeometry(0.5, 5, 1, 8).translate(0, 2.5, 0);
    const wp = weed.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < wp.count; i++) { const y = wp.getY(i); wp.setXYZ(i, wp.getX(i) * (1 - y / 6), y, Math.sin(y * 1.3) * 0.5); }
    weed.computeVertexNormals();
    const o = new THREE.Object3D();
    const put = (g: THREE.BufferGeometry, mt: THREE.Material, n: number, size: number) => {
      const im = new THREE.InstancedMesh(g, mt, n);
      for (let i = 0; i < n; i++) {
        const x = z.x0 - 30 + r() * (long - 100);
        const q = r() < 0.2 ? 5 + r() * 3 : -5.5 - r() ** 1.6 * 38;
        o.position.set(x, floor(x, q) - 0.2, q);
        o.rotation.set(0, r() * 6.28, 0);
        o.scale.setScalar(size * (0.7 + r() * 1.3));
        o.updateMatrix();
        im.setMatrixAt(i, o.matrix);
      }
      im.computeBoundingSphere();
      this.group.add(im);
    };
    for (const c of coral) put(tree, new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.6, emissive: c, emissiveIntensity: 0.18 }), Math.round(long / 11), 1.5);
    put(weed, new THREE.MeshPhysicalMaterial({ color: '#3f9a4c', roughness: 0.8, side: THREE.DoubleSide }), Math.round(long / 2.2), 1);
    put(rockShape(1, 2, 11), mat('#6f7f86', 'rock', {}, 0.6), Math.round(long / 9), 1.6);
  }

  /** The steel loop, with lights around it. */
  private loop(all: Pt[]) {
    const pts = thin(all, 2);
    const w = ROAD / 2;
    const white = new THREE.Color('#ffffff');
    this.add(ribbon(pts, [[w, 0], [w, 0.14], [w - 0.16, 0.14], [w - 0.18, 0], [0, 0], [-w + 0.18, 0], [-w + 0.16, 0.14], [-w, 0.14], [-w, 0], [-w, -0.16], [0, -0.16], [w, -0.16], [w, 0]], () => white, 2.4), mat(this.theme.metal, 'plates', { metalness: 0.7, roughness: 0.8, side: THREE.DoubleSide }));
    const ribs: THREE.BufferGeometry[] = [];
    for (let i = 4; i < all.length; i += 7) {
      const p = all[i];
      ribs.push(bar([p.x + Math.sin(p.a) * 0.24, p.y - Math.cos(p.a) * 0.24, p.z - w - 0.12], [p.x + Math.sin(p.a) * 0.24, p.y - Math.cos(p.a) * 0.24, p.z + w + 0.12], 0.07, 0.07, 8));
    }
    this.add(mergeGeometries(ribs), this.steel);
    const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 10, 8), this.lamp, Math.floor(all.length / 6) * 2);
    const m = new THREE.Matrix4();
    for (let i = 0; i < bulbs.count; i++) {
      const p = all[Math.floor(i / 2) * 6];
      bulbs.setMatrixAt(i, m.makeTranslation(p.x - Math.sin(p.a) * 0.18, p.y + Math.cos(p.a) * 0.18, p.z + (i % 2 ? w - 0.08 : -w + 0.08)));
    }
    this.group.add(bulbs);
    // two tall frames hold it up
    const a = all[0];
    const top = Math.max(...all.map((p) => p.y));
    const mid = all[all.length >> 1];
    for (const s of [1, -1]) {
      const z = mid.z + s * (w + 0.9);
      for (const d of [-1, 1]) this.add(bar([a.x + d * (top - a.y) * 0.62, -2, z + s * 1.6], [a.x + d * 0.3, top + 0.7, z], 0.2, 0.13), this.steel);
    }
    this.add(bar([a.x, top + 0.7, mid.z - w - 1], [a.x, top + 0.7, mid.z + w + 1], 0.16), this.steel);
    for (const q of [all[all.length >> 2], all[(all.length * 3) >> 2]]) {
      const o = Math.sign(q.x - a.x);
      this.add(bar([q.x + o * 0.3, q.y, q.z], [q.x + o * 2.4, -2, q.z], 0.16), this.steel);
    }
  }

  /** A glass pipe with a steel floor and rings of light. */
  private tube(all: Pt[]) {
    const pts = thin(all, 2);
    const sides = 22;
    const at = (p: Pt, u: number, r: number): V3 => {
      const c = TUBE_R - Math.cos(u) * r;
      return [p.x - Math.sin(p.a) * c, p.y + Math.cos(p.a) * c, p.z + Math.sin(u) * r];
    };
    const shell = (r: number, from: number, to: number, n: number) => {
      const white = new THREE.Color('#ffffff');
      return grid(n, pts.length - 1, (j, i) => { const u = from + ((to - from) * j) / n; return { p: at(pts[i], u, r), c: white, uv: [(u * r) / 2.4, (i * STEP * 2) / 2.4] }; });
    };
    this.add(shell(TUBE_R + 0.04, -0.62, 0.62, 8), mat(this.theme.metal, 'plates', { metalness: 0.6, roughness: 0.8, side: THREE.DoubleSide }));
    const glass = this.add(shell(TUBE_R, 0.62, Math.PI * 2 - 0.62, sides), new THREE.MeshPhysicalMaterial({
      color: C(this.theme.lamp).lerp(C('#cfe6f2'), 0.75), roughness: 0.04, metalness: 0, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 2.2, clearcoat: 1,
    }), false);
    glass.renderOrder = 3;
    for (const u of [0.62, -0.62]) this.add(ribbon(pts, [[Math.sin(u) * TUBE_R - 0.07, TUBE_R - Math.cos(u) * TUBE_R + 0.07], [Math.sin(u) * TUBE_R + 0.07, TUBE_R - Math.cos(u) * TUBE_R + 0.07], [Math.sin(u) * TUBE_R + 0.07, TUBE_R - Math.cos(u) * TUBE_R - 0.07]], () => new THREE.Color('#ffffff')), this.steel);
    const ring = new THREE.TorusGeometry(TUBE_R + 0.03, 0.075, 8, 40).rotateY(Math.PI / 2);
    const thick = new THREE.TorusGeometry(TUBE_R + 0.2, 0.26, 14, 44).rotateY(Math.PI / 2);
    const rings: [THREE.BufferGeometry, Pt, boolean][] = [];
    for (let i = 14; i < all.length - 8; i += 14) rings.push([ring, all[i], (i / 14) % 2 === 0]);
    const spin = (g: THREE.BufferGeometry, p: Pt) => g.clone().rotateZ(p.a).translate(p.x - Math.sin(p.a) * TUBE_R, p.y + Math.cos(p.a) * TUBE_R, p.z);
    const lit = rings.filter((r) => r[2]).map(([g, p]) => spin(g, p));
    const plain = rings.filter((r) => !r[2]).map(([g, p]) => spin(g, p));
    if (lit.length) this.add(mergeGeometries(lit), this.lamp, false);
    if (plain.length) this.add(mergeGeometries(plain), this.steel);
    for (const p of [all[0], all[all.length - 1]]) {
      this.add(spin(thick, p), mat('#d8b21a', 'metal', { metalness: 0.4, roughness: 0.7 }));
      this.add(spin(new THREE.TorusGeometry(TUBE_R + 0.42, 0.06, 8, 44).rotateY(Math.PI / 2), p), this.lamp, false);
    }
    for (let i = 10; i < all.length; i += 36) if (!all[i].loop && Math.abs(all[i].a) < 0.7) this.legs(all[i], 1.2, 0.1);
    for (let i = 1; i < all.length; i++) if (all[i].loop && all[i].loop !== all[i - 1].loop) {
      const n = all.filter((p) => p.loop === all[i].loop).length;
      for (const f of [0.25, 0.75]) {
        const q = all[i + Math.floor(n * f)];
        const o = Math.sign(q.x - all[i].x);
        this.add(bar([q.x + o * 0.2, q.y, q.z], [q.x + o * 2.6, -2, q.z], 0.18), this.steel);
      }
    }
  }

  private height(x: number, z: number, seed: number) {
    const d = -z - 17;
    if (d < 0) return -3;
    const t = this.theme;
    const rise = Math.min(1, d / 26);
    const far = Math.min(1, d / 170);
    const ridge = 1 - Math.abs(noise3(x * 0.011 + seed, 7, z * 0.011) * 2.2 - 1.05);
    return -2.5 + rise * (4 + noise3(x * 0.05 + seed, 1, z * 0.05) * 8) * Math.min(1, t.peaks / 20) + far * far * t.peaks * Math.max(0, ridge) * 1.9 + noise3(x * 0.16, 2, z * 0.16) * 2 * rise + (t.peaks < 5 ? rise * 3 : 0);
  }
  /** Hills behind the track. */
  private land(seed: number) {
    const t = this.theme;
    const from = -160;
    const to = this.track.length + 420;
    const cols = Math.min(260, Math.round((to - from) / 5));
    const a = C(t.land);
    const b = C(t.land2);
    const beach = C(t.wall2);
    const snow = C('#f3f7fb');
    const g = grid(cols, 40, (i, j) => {
      const u = j / 40;
      const z = -14 - 300 * u ** 1.7;
      const x = from + ((to - from) * i) / cols;
      const y = this.height(x, z, seed);
      const slope = Math.abs(this.height(x + 2, z, seed) - y) + Math.abs(this.height(x, z - 2, seed) - y);
      const c = a.clone().lerp(b, Math.min(1, slope * 0.38 + noise3(x * 0.06, 9, z * 0.06) * 0.5));
      if (y < 1.2) c.lerp(beach, 0.75).multiplyScalar(0.8);
      if (t.snowcap && slope < 2.6) c.lerp(snow, 0.8);
      return { p: [x, y, z], c, uv: [x / 19 + z / 60, z / 19] };
    });
    const m = this.add(g, painted('ground', { roughness: 1, normalScale: new THREE.Vector2(0.55, 0.55) }), false);
    m.receiveShadow = true;
    this.hills = m;
  }

  private nature(seed: number) {
    const t = this.theme;
    const r = dice(seed + 3);
    const long = this.track.length + 260;
    const spots: Record<string, THREE.Matrix4[]> = {};
    const o = new THREE.Object3D();
    const place = (kind: Prop, x: number, y: number, z: number, s: number) => {
      o.position.set(x, y, z);
      o.rotation.set(0, r() * 6.28, 0);
      o.scale.set(s * (0.85 + r() * 0.3), s * (0.85 + r() * 0.35), s * (0.85 + r() * 0.3));
      if (kind === 'tower') { o.rotation.y = 0; o.scale.set(6 + r() * 8, 14 + r() * 44 * Math.min(1, -z / 90), 6 + r() * 8); }
      o.updateMatrix();
      (spots[kind] ??= []).push(o.matrix.clone());
    };
    const many = Math.round(long * (t.props[0] === 'tower' ? 0.28 : 0.75));
    for (let i = 0; i < many; i++) {
      const x = -90 + r() * (long + 90);
      const z = -21 - r() ** 1.8 * (t.props[0] === 'tower' ? 190 : 110);
      const y = this.height(x, z, seed);
      if (y < 0.7) continue;
      const kind = t.props[Math.floor(r() * t.props.length)];
      place(kind, x, y - 0.15, z, (kind === 'rock' ? 1.4 : 1.15) * (0.8 + r() * 0.9));
    }
    // little rocks and tufts next to the road
    const small: THREE.Matrix4[] = [];
    const tufts: THREE.Matrix4[] = [];
    for (const run of runs(this.track)) if (run.style === 'ground') for (let i = 6; i < run.pts.length - 6; i += 3) {
      const p = run.pts[i];
      if (p.style === 'ramp') continue;
      const s = (r() < 0.62 ? -1 : 1) * (2.75 + r() * 1.4);
      o.position.set(p.x, p.y - 0.03, p.z + s);
      o.rotation.set(r(), r() * 6, r());
      const k = r() < 0.12 ? 0.3 + r() * 0.35 : 0.07 + r() * 0.13;
      o.scale.set(k * 1.3, k, k);
      if (i % 2 || !t.grass) { o.updateMatrix(); small.push(o.matrix.clone()); }
      if (t.grass) {
        o.position.set(p.x + r(), p.y - 0.05, p.z + (r() < 0.6 ? -1 : 1) * (2.5 + r() * 1.8));
        o.rotation.set(0, r() * 6, 0);
        o.scale.setScalar(0.5 + r() * 0.7);
        o.updateMatrix();
        tufts.push(o.matrix.clone());
      }
    }
    const spread = (g: THREE.BufferGeometry, m: THREE.Material, list: THREE.Matrix4[], shadow: boolean) => {
      // split along the map, so what's out of view isn't drawn
      const parts = new Map<number, THREE.Matrix4[]>();
      for (const x of list) { const k = Math.floor(x.elements[12] / 90); parts.set(k, [...(parts.get(k) ?? []), x]); }
      for (const p of parts.values()) {
        const im = new THREE.InstancedMesh(g, m, p.length);
        p.forEach((x, i) => im.setMatrixAt(i, x));
        im.castShadow = shadow;
        im.receiveShadow = true;
        im.computeBoundingSphere();
        this.group.add(im);
      }
    };
    const rockG = rockShape(1, 2, 7);
    const rockM = mat(new THREE.Color(t.wall).lerp(new THREE.Color(t.wall2), 0.4), 'rock', {}, 0.6);
    spread(rockG, rockM, small, true);
    if (tufts.length) spread(tuft(), new THREE.MeshStandardMaterial({ color: t.grass, roughness: 0.9, side: THREE.DoubleSide, vertexColors: true }), tufts, false);
    for (const [k, list] of Object.entries(spots)) for (const [g, m] of plant(k as Prop, t, rockG, rockM)) spread(g, m, list, false);
  }

  free() { dispose(this.group); this.group.removeFromParent(); }
}

function flip(g: THREE.BufferGeometry) {
  const i = g.index!.array;
  for (let k = 0; k < i.length; k += 3) { const a = i[k]; i[k] = i[k + 1]; i[k + 1] = a; }
}
/** A lumpy ball, like a bit of cloud. */
function puff(): THREE.BufferGeometry {
  const g = mergeVertices(new THREE.IcosahedronGeometry(1, 5).deleteAttribute('uv').deleteAttribute('normal'));
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const lump = (f: number) => 1 - Math.abs(noise3(x * f + 9, y * f + 5, z * f + 3) * 2 - 1);
    const k = 0.72 + lump(1.9) * 0.24 + lump(4.1) * 0.12;
    p.setXYZ(i, x * k, y * k, z * k);
  }
  g.computeVertexNormals();
  return g;
}
export function rockShape(r: number, detail: number, seed: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(r, detail + 1);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i) / r, p.getY(i) / r, p.getZ(i) / r];
    const d = 0.62 + noise3(x * 1.4 + seed, y * 1.4, z * 1.4) * 0.6 + noise3(x * 4 + seed, y * 4, z * 4) * 0.18;
    p.setXYZ(i, x * d * r, y * d * r, z * d * r);
  }
  g.computeVertexNormals();
  return g;
}
function tuft(): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const r = dice(9);
  for (let i = 0; i < 16; i++) {
    const a = r() * 6.28;
    const d = r() * 0.22;
    const [x, z] = [Math.cos(a) * d, Math.sin(a) * d];
    const h = 0.35 + r() * 0.4;
    const w = 0.025;
    const [lx, lz] = [x + Math.cos(a) * h * 0.45, z + Math.sin(a) * h * 0.45];
    pos.push(x - w * Math.sin(a), 0, z + w * Math.cos(a), x + w * Math.sin(a), 0, z - w * Math.cos(a), lx, h, lz);
    col.push(0.35, 0.35, 0.35, 0.35, 0.35, 0.35, 1.15, 1.15, 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const n = new Float32Array(pos.length).fill(0);
  for (let i = 1; i < n.length; i += 3) n[i] = 1;
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  return g;
}

/** Leaves as many small cards, lit as if they were one round bush. */
function leaves(blobs: [number, number, number, number][], n: number, size: number, seed: number, long = 1): THREE.BufferGeometry {
  const r = dice(seed);
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const v = new THREE.Vector3();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  for (const [bx, by, bz, br] of blobs) for (let i = 0; i < n; i++) {
    v.set(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1).normalize();
    const d = br * (0.55 + r() * 0.5);
    const c = [bx + v.x * d, by + v.y * d * 0.8, bz + v.z * d];
    a.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize().multiplyScalar(size * long * (0.6 + r() * 0.8));
    b.crossVectors(a, v).normalize().multiplyScalar(size * 0.42);
    const shade = 0.42 + 0.42 * (v.y * 0.5 + 0.5) + r() * 0.35;
    for (const [s, t] of [[-1, 0], [0, 1], [1, 0], [-1, 0], [0, -1], [1, 0]]) {
      pos.push(c[0] + a.x * s + b.x * t, c[1] + a.y * s + b.y * t, c[2] + a.z * s + b.z * t);
      nor.push(v.x, v.y + 0.35, v.z);
      col.push(shade, shade, shade * 0.9);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}
const plain = (g: THREE.BufferGeometry) => { const q = g.index ? g.toNonIndexed() : g; return q; };

function plant(k: Prop, t: Theme, rockG: THREE.BufferGeometry, rockM: THREE.Material): [THREE.BufferGeometry, THREE.Material][] {
  const bark = (c: string) => mat(c, 'bark', {}, 1.5);
  const leaf = (c: string) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, side: THREE.DoubleSide, vertexColors: true });
  if (k === 'rock') return [[rockG, rockM]];
  if (k === 'crystal') {
    const g = [0, 1, 2, 3, 4].map((i) => plain(new THREE.ConeGeometry(0.3 + (i % 2) * 0.15, 2 + (i % 3) * 0.9, 6)).translate(0, 1, 0).rotateZ((i - 2) * 0.32).rotateY(i * 1.3));
    return [[mergeGeometries(g), new THREE.MeshPhysicalMaterial({ color: t.lamp, emissive: t.lamp, emissiveIntensity: 0.7, roughness: 0.1, flatShading: true, clearcoat: 1 })]];
  }
  if (k === 'cactus') {
    const g = [
      loft([[0, 0, 0.3, 0.3], [1.5, 0, 0.36, 0.36], [3.2, 0, 0.32, 0.32], [3.9, 0, 0.06, 0.06]], 16).rotateZ(Math.PI / 2),
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 1.5, 0], [0.8, 1.6, 0], [1.05, 2, 0], [1.05, 3, 0]].map((p) => new THREE.Vector3(...(p as V3)))), 14, 0.2, 10),
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 1.1, 0], [-0.7, 1.2, 0.1], [-0.95, 1.6, 0.1], [-0.95, 2.3, 0.1]].map((p) => new THREE.Vector3(...(p as V3)))), 14, 0.18, 10),
      new THREE.SphereGeometry(0.2, 10, 8).translate(1.05, 3, 0), new THREE.SphereGeometry(0.18, 10, 8).translate(-0.95, 2.3, 0.1),
    ];
    return [[mergeGeometries(g), mat('#5f8448', 'bark', {}, 2)]];
  }
  if (k === 'palm') {
    const trunk = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, -0.3, 0], [0.25, 2, 0], [0.75, 4, 0], [1.5, 6, 0]].map((p) => new THREE.Vector3(...(p as V3)))), 18, 0.17, 9);
    const pos: number[] = [];
    const nor: number[] = [];
    const col: number[] = [];
    const r = dice(4);
    for (let f = 0; f < 15; f++) {
      const a = (f / 15) * 6.28 + r() * 0.3;
      const up = 0.9 - (f % 3) * 0.5;
      const at = (u: number): V3 => [1.5 + Math.cos(a) * u * 2.9, 6 + up * u * 1.7 - u * u * 2.7, Math.sin(a) * u * 2.9];
      for (let i = 0; i < 16; i++) for (const s of [1, -1]) {
        const u = i / 16;
        const p = at(u);
        const q = at(u + 0.055);
        const l = 0.75 * Math.sin(Math.PI * Math.min(1, u + 0.14));
        const tip = [p[0] + Math.cos(a) * 0.4 - Math.sin(a) * s * l, p[1] - l * 0.5, p[2] + Math.sin(a) * 0.4 + Math.cos(a) * s * l];
        pos.push(...p, ...q, ...tip);
        nor.push(0, 1, 0, 0, 1, 0, -Math.sin(a) * s * 0.6, 0.8, Math.cos(a) * s * 0.6);
        const c = 0.7 + r() * 0.5;
        for (let v = 0; v < 3; v++) col.push(c, c, c);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return [[trunk, bark('#a38a68')], [g, leaf('#4d8a2c')]];
  }
  if (k === 'pine' || k === 'snowpine') {
    const pos: number[] = [];
    const nor: number[] = [];
    const col: number[] = [];
    const r = dice(12);
    for (let i = 0; i < 1000; i++) {
      const u = r();
      const y = 0.9 + u * 6.2;
      const wide = (1 - u) * 1.75 * (0.72 + 0.28 * Math.abs(Math.sin(u * 28))) + 0.05;
      const a = r() * 6.28;
      const d = wide * (0.45 + r() * 0.6);
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const w = 0.17;
      const l = 0.5;
      pos.push(c * d - s * w, y, s * d + c * w, c * d + s * w, y, s * d - c * w, c * (d + l), y - 0.33, s * (d + l));
      for (let v = 0; v < 3; v++) nor.push(c * 0.8, 0.6, s * 0.8);
      const b = k === 'snowpine' && r() < 0.5 ? 3.6 : 0.5 + r() * 0.6 + d * 0.15;
      for (let v = 0; v < 3; v++) col.push(b * (k === 'snowpine' && b > 3 ? 1.35 : 1), b, b * (k === 'snowpine' && b > 3 ? 1.5 : 1));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return [[new THREE.CylinderGeometry(0.05, 0.2, 7, 8).translate(0, 3.3, 0), bark('#5a4030')], [g, leaf('#33573a')]];
  }
  if (k === 'dead' || k === 'burnt') {
    const b = [bar([0, -0.3, 0], [0.2, 2.6, 0], 0.24, 0.14), bar([0.2, 2.5, 0], [-0.3, 4.6, 0.3], 0.14, 0.05), bar([0.15, 2, 0], [1.3, 3.7, -0.3], 0.1, 0.03), bar([0.1, 1.6, 0], [-1.1, 2.9, -0.5], 0.1, 0.03), bar([-0.05, 3.5, 0.1], [0.7, 4.7, 0.5], 0.07, 0.02), bar([0.8, 3, -0.2], [1.6, 3.4, 0.4], 0.05, 0.02), bar([-0.6, 2.3, -0.3], [-1.3, 2.4, 0.4], 0.05, 0.02)];
    const out: [THREE.BufferGeometry, THREE.Material][] = [[mergeGeometries(b), bark(k === 'burnt' ? '#1b1513' : '#6a5c49')]];
    if (k === 'dead') out.push([leaves([[-0.2, 4.2, 0.2, 0.9], [1.2, 3.4, -0.2, 0.8], [-1, 2.6, -0.3, 0.7]], 70, 0.1, 3, 3.6), leaf('#7c8a4a')]);
    return out;
  }
  if (k === 'tower') {
    // unit box, stretched for every building; windows come from a picture
    const g = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const c = document.createElement('canvas');
    c.width = 128; c.height = 256;
    const x = c.getContext('2d')!;
    x.fillStyle = '#000';
    x.fillRect(0, 0, 128, 256);
    const r = dice(31);
    for (let j = 0; j < 32; j++) for (let i = 0; i < 12; i++) if (r() < 0.42) {
      x.fillStyle = ['#ffd9a0', '#ffe9c9', '#9fd0ff', '#ff8fd0'][Math.floor(r() ** 1.6 * 4)];
      x.globalAlpha = 0.35 + r() * 0.65;
      x.fillRect(i * 10.6 + 2, j * 8 + 2, 6.6, 4.4);
    }
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    return [[g, new THREE.MeshStandardMaterial({ color: '#20253a', roughness: 0.35, metalness: 0.5, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 1.5 })]];
  }
  const autumn = k === 'autumn';
  const h = k === 'jungle' ? 5 : 3.4;
  const crown: [number, number, number, number][] = [[0, h + 0.7, 0, 1.6], [1.2, h, 0.4, 1.15], [-1.2, h + 0.1, -0.3, 1.2], [0.2, h - 0.1, -1.1, 1.1], [-0.2, h + 0.1, 1.1, 1.1]];
  return [
    [mergeGeometries([bar([0, -0.3, 0], [0, h, 0], 0.26, 0.15), bar([0, h - 1.4, 0], [1.1, h, 0.3], 0.1, 0.05), bar([0, h - 1.1, 0], [-1.1, h, -0.3], 0.1, 0.05)]), bark('#5d4835')],
    [leaves(crown, 170, k === 'jungle' ? 0.3 : 0.2, 8, 1.3), leaf(autumn ? '#c9641c' : '#3f7a26')],
  ];
}

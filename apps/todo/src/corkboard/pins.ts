import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

// The classic set: red, green, yellow, white and blue.
export const PIN_COLORS = ['#d42a24', '#1f9a4c', '#f2cc1f', '#f1efe9', '#1f4fc4'];
const PIN_LEAN = 0.55;
const PIN_TILT = 0.6;

/**
 * A classic spool push pin: a wide flared flange on the paper with the steel needle coming
 * out of it, a long waisted grip, and a smaller rim at the end you push. Every pin leans the same way, as if pushed in by
 * the same hand, so the grip shows.
 */
function makePin(color: string): THREE.Group {
  const g = new THREE.Group();
  const plastic = new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.38,
    clearcoat: 0.6,
    clearcoatRoughness: 0.2,
    envMapIntensity: 1.8,
  });
  const metal = new THREE.MeshStandardMaterial({ color: '#d4d7dc', metalness: 1, roughness: 0.18, envMapIntensity: 2.2 });
  // Profile from the paper (y = 0) up to the end you push, as [radius, height]. The wide flared
  // end sits against the board with the needle coming out of it; the far end is a smaller rim.
  const profile = [
    [0, 0],
    [8.4, 0],
    [8.9, 0.8],
    [8.7, 1.7],
    [7.2, 2.5],
    [5.2, 4.2],
    [4.1, 6.8],
    [3.6, 10.5],
    [3.6, 15],
    [3.9, 18],
    [4.7, 20],
    [6.0, 21.6],
    [6.7, 22.6],
    [6.7, 23.6],
    [6.1, 24.2],
    [4.5, 24.2],
    [0, 23.9],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const geo = new THREE.LatheGeometry(profile, 40);
  geo.computeVertexNormals();
  const head = new THREE.Mesh(geo, plastic);
  head.rotation.x = Math.PI / 2;
  head.position.z = 1.5;
  const needle = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.45, 12, 10), metal);
  needle.rotation.x = Math.PI / 2;
  needle.position.z = -4;
  // Pins cast real shadows from the key light onto the paper and cork.
  head.castShadow = true;
  needle.castShadow = true;
  const lean = new THREE.Group();
  const tilt = new THREE.Group();
  lean.rotation.z = PIN_LEAN;
  tilt.rotation.x = PIN_TILT;
  tilt.add(head, needle);
  lean.add(tilt);
  g.add(lean);
  return g;
}


/** Size of a pin picture, in CSS pixels. */
export const PIN_SIZE = 60;
/** How much bigger than life the pin is drawn: the board is seen from close up. */
const ZOOM = 1.35;
/** Where the needle goes into the board, within the picture. */
export const PIN_HOLE = { x: PIN_SIZE / 2 - 2.5 * ZOOM, y: PIN_SIZE / 2 - 4.5 * ZOOM };
const cache = new Map<string, string>();

/**
 * A picture of a 3D push pin, rendered once per colour with three.js and then used as an ordinary
 * image, so the board itself is plain HTML.
 */
export function pinImage(color: string): string {
  const hit = cache.get(color);
  if (hit) return hit;
  try {
    const scale = 3;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.setSize(PIN_SIZE * scale, PIN_SIZE * scale, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.setClearColor(0x000000, 0);
    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.12;
    pmrem.dispose();
    scene.add(new THREE.HemisphereLight('#fff8ee', '#6a4a30', 1.3));
    const key = new THREE.DirectionalLight('#fff3e2', 2.4);
    key.position.set(-350, 500, 800);
    scene.add(key);
    const half = PIN_SIZE / 2 / ZOOM;
    const camera = new THREE.OrthographicCamera(-half, half, half, -half, 1, 200);
    camera.position.set(0, 0, 100);
    const pin = makePin(color);
    // Put the needle's hole up and to the left of the middle, so the leaning grip fits.
    pin.position.set(-2.5, 4.5, 0);
    scene.add(pin);
    renderer.render(scene, camera);
    const url = renderer.domElement.toDataURL('image/png');
    renderer.dispose();
    renderer.forceContextLoss();
    cache.set(color, url);
    return url;
  } catch {
    return '';
  }
}

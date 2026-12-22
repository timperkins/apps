// The parts of the scene that never move: our daycare, the sidewalk, the grass and the rival
// daycare next door. Built once from primitives and canvas textures.
import * as THREE from 'three';
import {
  BIN,
  BOTTLE,
  CRATE,
  CRIBS,
  DESK,
  DOOR,
  FLOOR,
  PHONE,
  PX_PER_M,
  RIVAL,
  RIVAL_WINDOW,
  RIVAL_DOOR,
  RIVAL_FRONT_WINDOW,
  ROOM,
  TABLES,
} from '../game/constants';
import { mat } from './people';
import { carpet, concrete, grass, marble, playRug, poster, retroRug, sign, wallpaper, woodFloor, woodPanel } from './textures';

export const m = (px: number) => px / PX_PER_M;

const box = new THREE.BoxGeometry(1, 1, 1);
const cyl = new THREE.CylinderGeometry(1, 1, 1, 20);
const sph = new THREE.SphereGeometry(1, 20, 14);

export function part(
  g: THREE.BufferGeometry,
  material: THREE.Material,
  sx: number,
  sy: number,
  sz: number,
  x: number,
  y: number,
  z: number,
  parent?: THREE.Object3D,
) {
  const o = new THREE.Mesh(g, material);
  o.scale.set(sx, sy, sz);
  o.position.set(x, y, z);
  o.castShadow = true;
  o.receiveShadow = true;
  parent?.add(o);
  return o;
}
export const cube = (
  material: THREE.Material,
  sx: number,
  sy: number,
  sz: number,
  x: number,
  y: number,
  z: number,
  parent?: THREE.Object3D,
) => part(box, material, sx, sy, sz, x, y, z, parent);

const WALL_H = 2.7;
const LOW_WALL = 0.45;

export interface World {
  root: THREE.Group;
  phoneHandset: THREE.Object3D;
  mobiles: THREE.Object3D[];
  rivalWindowGlass: THREE.Mesh;
  frontGlass: THREE.Mesh;
  frontShards: THREE.Group;
  rivalDoor: THREE.Group;
  shards: THREE.Group;
  waterfall: THREE.Mesh;
  dayLights: THREE.Object3D[];
  nightLights: THREE.Object3D[];
  ourLamps: THREE.PointLight[];
  // Swappable looks for the nightly décor picks.
  looks: {
    floor: THREE.MeshStandardMaterial;
    floorTex: { plain: THREE.Texture; walnut: THREE.Texture };
    rug: THREE.MeshStandardMaterial;
    rugTex: { plain: THREE.Texture; retro: THREE.Texture };
    walls: THREE.MeshStandardMaterial[];
    wallTex: { paper: THREE.Texture[]; wood: THREE.Texture[] };
  };
  sparkles: THREE.Points;
  stoveGlow: THREE.Mesh;
}

export function buildWorld(): World {
  const root = new THREE.Group();
  const W = m(ROOM.x1 - ROOM.x0);
  const D = m(ROOM.y1 - ROOM.y0);
  const ox = m(ROOM.x0);
  const oz = m(ROOM.y0);

  // Ground: grass everywhere, sidewalk along the front, a street beyond it.
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 50), new THREE.MeshStandardMaterial({ map: grass(), roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(12, -0.02, 8);
  ground.receiveShadow = true;
  root.add(ground);
  const walk = new THREE.Mesh(
    new THREE.PlaneGeometry(28, 1.7),
    new THREE.MeshStandardMaterial({ map: concrete(), roughness: 0.95 }),
  );
  walk.rotation.x = -Math.PI / 2;
  walk.position.set(12.6, -0.005, m(ROOM.y1) + 0.95);
  walk.receiveShadow = true;
  root.add(walk);
  const street = new THREE.Mesh(new THREE.PlaneGeometry(80, 5), mat('#4a4a4f', 0.95));
  street.rotation.x = -Math.PI / 2;
  street.position.set(12, -0.01, m(ROOM.y1) + 4.6);
  street.receiveShadow = true;
  root.add(street);
  for (let x = -10; x < 40; x += 3) cube(mat('#f2f2f2', 0.9), 1.4, 0.01, 0.15, x, 0, m(ROOM.y1) + 4.6, root);
  const curb = cube(mat('#a9a59e', 0.9), 28, 0.12, 0.2, 12.6, 0.06, m(ROOM.y1) + 1.85, root);
  curb.castShadow = false;

  // Our floor: wood, the alphabet rug, and the lavender nap-room carpet.
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(W, D),
    new THREE.MeshStandardMaterial({ map: woodFloor(W / 3, D / 3), roughness: 0.7 }),
  );
  const floorTex = { plain: (floor.material as THREE.MeshStandardMaterial).map!, walnut: woodFloor(W / 3, D / 3, [120, 70, 40]) };
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(ox + W / 2, 0, oz + D / 2);
  floor.receiveShadow = true;
  root.add(floor);
  const rugW = m(FLOOR.x1 - FLOOR.x0 + 40);
  const rugD = m(FLOOR.y1 - FLOOR.y0 + 40);
  const rug = new THREE.Mesh(
    new THREE.PlaneGeometry(rugW, rugD),
    new THREE.MeshStandardMaterial({ map: playRug(), roughness: 1 }),
  );
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(m(FLOOR.x0 - 20) + rugW / 2, 0.005, m(FLOOR.y0 - 20) + rugD / 2);
  rug.receiveShadow = true;
  root.add(rug);
  const rugTex = { plain: (rug.material as THREE.MeshStandardMaterial).map!, retro: retroRug() };
  const napW = m(ROOM.x1 - 510);
  const napD = m(ROOM.y1 - 96);
  const nap = new THREE.Mesh(
    new THREE.PlaneGeometry(napW, napD),
    new THREE.MeshStandardMaterial({ map: carpet('#cdb4db', '#ffffff', 3, 4), roughness: 1 }),
  );
  nap.rotation.x = -Math.PI / 2;
  nap.position.set(m(510) + napW / 2, 0.006, m(96) + napD / 2);
  nap.receiveShadow = true;
  root.add(nap);

  // Walls: tall at the back and sides, cut down at the front so the camera can see in.
  const paper = new THREE.MeshStandardMaterial({ map: wallpaper('#fff1c9', '#ffe39e', W / 1.2), roughness: 0.9 });
  const paperSide = new THREE.MeshStandardMaterial({ map: wallpaper('#fff1c9', '#ffe39e', D / 1.2), roughness: 0.9 });
  const trim = mat('#f7f3ea', 0.6);
  const wallT = 0.16;
  const wallTex = { paper: [paper.map!, paperSide.map!], wood: [woodPanel(W / 2), woodPanel(D / 2)] };
  cube(paper, W, WALL_H, wallT, ox + W / 2, WALL_H / 2, oz, root);
  cube(paperSide, wallT, WALL_H, D, ox, WALL_H / 2, oz + D / 2, root);
  cube(paperSide, wallT, WALL_H, D, ox + W, WALL_H / 2, oz + D / 2, root);
  cube(trim, W, 0.14, 0.05, ox + W / 2, 0.07, oz + wallT / 2 + 0.02, root);
  cube(trim, W, 0.06, 0.04, ox + W / 2, 1.0, oz + wallT / 2 + 0.02, root);
  // Front wall, low, with a gap for the door.
  const doorL = m(DOOR.x - 26);
  const doorR = m(DOOR.x + 26);
  cube(trim, doorL - ox, LOW_WALL, wallT, ox + (doorL - ox) / 2, LOW_WALL / 2, oz + D, root);
  cube(trim, ox + W - doorR, LOW_WALL, wallT, doorR + (ox + W - doorR) / 2, LOW_WALL / 2, oz + D, root);
  const doormat = cube(mat('#8d6e63', 1), doorR - doorL, 0.01, 0.6, (doorL + doorR) / 2, 0.005, oz + D + 0.4, root);
  doormat.castShadow = false;
  // A wall between the play room and the nap room (with an opening).
  cube(paperSide, 0.1, 1.1, m(96 - ROOM.y0), m(510), 0.55, oz + m(96 - ROOM.y0) / 2, root);

  // Windows on the back wall with blue sky behind them.
  const sky = new THREE.MeshBasicMaterial({ color: '#bfe6ff' });
  for (const wx of [m(225), m(410)]) {
    cube(trim, 1.5, 1.1, 0.06, wx, 1.75, oz + 0.09, root);
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 0.92), sky);
    pane.position.set(wx, 1.75, oz + 0.13);
    root.add(pane);
    cube(trim, 0.05, 0.92, 0.03, wx, 1.75, oz + 0.14, root);
    for (const side of [-1, 1]) cube(mat('#ff9eb5', 0.95), 0.25, 1.25, 0.04, wx + side * 0.8, 1.7, oz + 0.16, root);
  }
  // Posters and a clock.
  const posters: [string, string, string, number][] = [
    ['🏆', 'Employee of the Month: nobody', '#fff3b0', m(505)],
    ['🙂', 'HAND WASHING SAVES LIVES', '#d0f4de', m(110)],
  ];
  for (const [e, cap, bg, x] of posters) {
    const pm = new THREE.Mesh(
      new THREE.PlaneGeometry(0.6, 0.75),
      new THREE.MeshStandardMaterial({ map: poster(e, cap, bg), roughness: 0.8 }),
    );
    pm.position.set(x, 1.85, oz + 0.1);
    root.add(pm);
  }
  const clock = part(cyl, mat('#ffffff', 0.4), 0.25, 0.04, 0.25, m(300), 2.2, oz + 0.12, root);
  clock.rotation.x = Math.PI / 2;
  cube(mat('#222'), 0.02, 0.18, 0.02, m(300), 2.24, oz + 0.15, root);

  // Stations ---------------------------------------------------------------
  const wood = mat('#a86f43', 0.6);
  const darkWood = mat('#6d4428', 0.6);
  const white = mat('#fafafa', 0.5);

  // Phone desk with an old corded phone.
  cube(wood, 1.2, 0.75, 0.6, m(PHONE.x), 0.375, m(PHONE.y) - 0.05, root);
  const phone = new THREE.Group();
  phone.position.set(m(PHONE.x), 0.78, m(PHONE.y));
  cube(mat('#d32f2f', 0.4), 0.3, 0.1, 0.22, 0, 0, 0, phone);
  const handset = new THREE.Group();
  cube(mat('#b71c1c', 0.4), 0.32, 0.06, 0.07, 0, 0.09, -0.04, handset);
  phone.add(handset);
  root.add(phone);
  cube(mat('#ffffff', 0.9), 0.2, 0.01, 0.15, m(PHONE.x) + 0.35, 0.755, m(PHONE.y), root); // sticky notes
  part(cyl, mat('#f5f5f5', 0.5), 0.05, 0.1, 0.05, m(PHONE.x) - 0.4, 0.8, m(PHONE.y), root); // sad cold coffee

  // Kitchen: counter, cabinets, stove and fridge.
  cube(white, 2.0, 0.85, 0.65, m(BOTTLE.x), 0.425, m(BOTTLE.y) - 0.1, root);
  cube(mat('#e0e0e0', 0.3), 2.04, 0.05, 0.7, m(BOTTLE.x), 0.87, m(BOTTLE.y) - 0.1, root);
  const stove = cube(mat('#333', 0.4), 0.6, 0.02, 0.45, m(BOTTLE.x) + 0.35, 0.9, m(BOTTLE.y) - 0.1, root);
  const stoveGlow = part(
    cyl,
    new THREE.MeshStandardMaterial({ color: '#ff5722', emissive: '#ff3d00', emissiveIntensity: 0.4 }),
    0.13,
    0.01,
    0.13,
    m(BOTTLE.x) + 0.35,
    0.915,
    m(BOTTLE.y) - 0.1,
    root,
  );
  void stove;
  for (let i = 0; i < 3; i++) {
    part(
      cyl,
      mat('#e3f2fd', 0.2, { transparent: true, opacity: 0.8 }),
      0.04,
      0.16,
      0.04,
      m(BOTTLE.x) - 0.5 + i * 0.13,
      0.97,
      m(BOTTLE.y) - 0.15,
      root,
    );
    part(sph, mat('#ffcc80', 0.5), 0.03, 0.04, 0.03, m(BOTTLE.x) - 0.5 + i * 0.13, 1.07, m(BOTTLE.y) - 0.15, root);
  }
  cube(mat('#dfe6ea', 0.3), 0.75, 1.9, 0.7, m(BOTTLE.x) - 1.45, 0.95, m(BOTTLE.y) - 0.1, root); // fridge
  cube(mat('#9aa5ab', 0.3), 0.04, 0.5, 0.04, m(BOTTLE.x) - 1.15, 1.2, m(BOTTLE.y) + 0.26, root);
  // Upper cabinets.
  cube(white, 2.0, 0.6, 0.35, m(BOTTLE.x), 2.05, m(ROOM.y0) + 0.25, root);

  // Changing tables.
  for (const t of TABLES) {
    cube(white, 1.3, 0.9, 0.62, m(t.x), 0.45, m(t.y) - 0.05, root);
    cube(mat('#81d4fa', 0.8), 1.2, 0.08, 0.55, m(t.x), 0.94, m(t.y) - 0.05, root);
    for (const dx of [-0.42, 0, 0.42]) cube(mat('#e0e0e0', 0.6), 0.36, 0.25, 0.02, m(t.x) + dx, 0.55, m(t.y) + 0.27, root);
  }
  // Toy bin: a wicker basket.
  part(cyl, mat('#c8a165', 0.95), 0.42, 0.55, 0.42, m(BIN.x), 0.275, m(BIN.y), root);
  part(new THREE.TorusGeometry(0.42, 0.04, 8, 24), mat('#a67c3d', 0.9), 1, 1, 1, m(BIN.x), 0.55, m(BIN.y), root).rotation.x =
    Math.PI / 2;
  // Bookshelf and a plant in the corner.
  cube(darkWood, 0.9, 1.6, 0.35, m(600), 0.8, m(ROOM.y0) + 0.25, root);
  const bookColors = ['#e57373', '#64b5f6', '#81c784', '#ffd54f', '#ba68c8'];
  for (let shelf = 0; shelf < 3; shelf++)
    for (let i = 0; i < 5; i++)
      cube(
        mat(bookColors[(i + shelf) % 5], 0.8),
        0.12,
        0.3,
        0.25,
        m(600) - 0.3 + i * 0.15,
        0.4 + shelf * 0.5,
        m(ROOM.y0) + 0.25,
        root,
      );
  part(cyl, mat('#d0835a', 0.9), 0.18, 0.35, 0.18, m(40), 0.175, m(150), root);
  part(sph, mat('#4caf50', 0.9), 0.35, 0.45, 0.35, m(40), 0.7, m(150), root);

  // Cribs with spinning mobiles.
  const mobiles: THREE.Object3D[] = [];
  for (const c of CRIBS) {
    const g = new THREE.Group();
    g.position.set(m(c.x), 0, m(c.y));
    const frame = mat('#fffaf0', 0.6);
    cube(frame, 1.05, 0.12, 0.75, 0, 0.35, 0, g);
    cube(mat('#ffffff', 0.9), 0.98, 0.1, 0.68, 0, 0.45, 0, g);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) cube(frame, 0.06, 0.95, 0.06, sx * 0.5, 0.47, sz * 0.35, g);
    for (let i = 0; i < 9; i++) {
      for (const sz of [-1, 1]) cube(frame, 0.025, 0.5, 0.025, -0.4 + i * 0.1, 0.68, sz * 0.35, g);
    }
    for (const sz of [-1, 1]) cube(frame, 1.05, 0.05, 0.05, 0, 0.94, sz * 0.35, g);
    const mobile = new THREE.Group();
    mobile.position.set(0, 1.4, 0);
    cube(mat('#ddd'), 0.02, 0.4, 0.02, 0, 0.2, -0.35, mobile).position.set(0, 0.25, 0);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      part(
        sph,
        mat(['#ffd166', '#ef476f', '#06d6a0', '#118ab2'][i], 0.5),
        0.06,
        0.06,
        0.06,
        Math.cos(a) * 0.2,
        0,
        Math.sin(a) * 0.2,
        mobile,
      );
    }
    g.add(mobile);
    mobiles.push(mobile);
    root.add(g);
  }

  // Front desk with a computer.
  cube(darkWood, 2.0, 1.0, 0.5, m(DESK.x), 0.5, m(DESK.y) + 0.25, root);
  cube(mat('#c9a27e', 0.5), 2.1, 0.05, 0.6, m(DESK.x), 1.02, m(DESK.y) + 0.25, root);
  cube(mat('#222', 0.4), 0.45, 0.32, 0.04, m(DESK.x) + 0.4, 1.25, m(DESK.y) + 0.15, root);
  cube(
    mat('#5ec8ff', 0.2, { emissive: '#1e88e5', emissiveIntensity: 0.3 }),
    0.4,
    0.26,
    0.01,
    m(DESK.x) + 0.4,
    1.25,
    m(DESK.y) + 0.175,
    root,
  );
  part(sph, mat('#ffeb3b', 0.6), 0.06, 0.06, 0.06, m(DESK.x) - 0.6, 1.1, m(DESK.y) + 0.3, root); // the "ring for service" bell
  const signTex = sign('TINY TOTS', 'Daycare · est. who knows', '#fff3e0', '#d84315');
  const ourSign = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 1),
    new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.7 }),
  );
  ourSign.position.set(m(DOOR.x) + 2.2, 0.62, m(ROOM.y1) + 0.12);
  ourSign.rotation.x = -0.25;
  root.add(ourSign);

  // The rival daycare --------------------------------------------------------
  const rW = m(RIVAL.x1 - RIVAL.x0);
  const rD = m(RIVAL.y1 - RIVAL.y0);
  const rox = m(RIVAL.x0);
  const roz = m(RIVAL.y0);
  const rFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(rW, rD),
    new THREE.MeshStandardMaterial({ map: marble(rW / 2, rD / 2), roughness: 0.25, metalness: 0.05 }),
  );
  rFloor.rotation.x = -Math.PI / 2;
  rFloor.position.set(rox + rW / 2, 0.002, roz + rD / 2);
  rFloor.receiveShadow = true;
  root.add(rFloor);
  const pink = mat('#ffe4ef', 0.6);
  const gold = mat('#d4af37', 0.3, { metalness: 0.8 });
  cube(pink, rW, WALL_H + 0.5, wallT, rox + rW / 2, (WALL_H + 0.5) / 2, roz, root);
  cube(pink, wallT, WALL_H + 0.5, rD, rox + rW, (WALL_H + 0.5) / 2, roz + rD / 2, root);
  // Left wall (facing us) with the side window that gets broken.
  const wy = m(RIVAL_WINDOW.y);
  const wh = m(RIVAL_WINDOW.half);
  cube(pink, wallT, WALL_H + 0.5, wy - wh - roz, rox, (WALL_H + 0.5) / 2, roz + (wy - wh - roz) / 2, root);
  cube(pink, wallT, WALL_H + 0.5, roz + rD - (wy + wh), rox, (WALL_H + 0.5) / 2, wy + wh + (roz + rD - (wy + wh)) / 2, root);
  cube(pink, wallT, 0.5, wh * 2, rox, 0.25, wy, root); // sill (low, so you can climb through)
  cube(pink, wallT, 1.1, wh * 2, rox, WALL_H + 0.5 - 0.55, wy, root);
  cube(gold, 0.2, 0.06, wh * 2 + 0.1, rox, 0.52, wy, root);
  const rivalWindowGlass = new THREE.Mesh(
    new THREE.BoxGeometry(0.04, WALL_H + 0.5 - 1.1 - 0.5, wh * 2),
    new THREE.MeshStandardMaterial({ color: '#cfefff', transparent: true, opacity: 0.35, roughness: 0.05, metalness: 0.2 }),
  );
  rivalWindowGlass.position.set(rox, 0.5 + (WALL_H + 0.5 - 1.6) / 2, wy);
  root.add(rivalWindowGlass);
  const shards = new THREE.Group();
  for (let i = 0; i < 14; i++) {
    const sh = cube(
      mat('#dff6ff', 0.05, { transparent: true, opacity: 0.6 }),
      0.08 + Math.random() * 0.1,
      0.01,
      0.05 + Math.random() * 0.08,
      rox + 0.2 + Math.random() * 0.8,
      0.01,
      wy - wh + Math.random() * wh * 2,
      shards,
    );
    sh.rotation.y = Math.random() * 3;
  }
  shards.visible = false;
  root.add(shards);
  // Front: a glass showroom wall on a low pink base, with a glass door and one big front window.
  const fz = roz + rD;
  const doorX = m(RIVAL_DOOR.x);
  const dh = m(RIVAL_DOOR.half);
  const fwX = m(RIVAL_FRONT_WINDOW.x);
  const fwh = m(RIVAL_FRONT_WINDOW.half);
  const glassM = new THREE.MeshStandardMaterial({
    color: '#d8f3ff',
    transparent: true,
    opacity: 0.22,
    roughness: 0.05,
    metalness: 0.3,
  });
  const glassH = WALL_H - 0.55;
  // Base and glass in three runs: left of the door, between door and window, right of the window.
  const runs: [number, number][] = [
    [rox, doorX - dh],
    [doorX + dh, fwX - fwh],
    [fwX + fwh, rox + rW],
  ];
  for (const [x0, x1] of runs) {
    cube(pink, x1 - x0, 0.55, wallT, (x0 + x1) / 2, 0.275, fz, root);
    cube(gold, x1 - x0, 0.06, 0.1, (x0 + x1) / 2, 0.58, fz, root);
    cube(glassM, x1 - x0, glassH, 0.04, (x0 + x1) / 2, 0.55 + glassH / 2, fz, root).castShadow = false;
  }
  cube(gold, rW, 0.08, 0.12, rox + rW / 2, WALL_H, fz, root); // header
  for (const x of [doorX - dh, doorX + dh, fwX - fwh, fwX + fwh]) cube(gold, 0.08, WALL_H, 0.1, x, WALL_H / 2, fz, root);
  // The front window: base below, breakable glass above.
  cube(pink, fwh * 2, 0.4, wallT, fwX, 0.2, fz, root);
  const frontGlass = cube(glassM.clone(), fwh * 2, WALL_H - 0.4, 0.05, fwX, 0.4 + (WALL_H - 0.4) / 2, fz, root);
  (frontGlass.material as THREE.MeshStandardMaterial).opacity = 0.35;
  const frontShards = new THREE.Group();
  for (let i = 0; i < 14; i++) {
    const sh = cube(
      mat('#dff6ff', 0.05, { transparent: true, opacity: 0.6 }),
      0.08 + Math.random() * 0.1,
      0.01,
      0.05 + Math.random() * 0.08,
      fwX - fwh + Math.random() * fwh * 2,
      0.01,
      fz + 0.1 + Math.random() * 0.7,
      frontShards,
    );
    sh.rotation.y = Math.random() * 3;
  }
  frontShards.visible = false;
  root.add(frontShards);
  // The door swings on its left hinge.
  const door = new THREE.Group();
  door.position.set(doorX - dh, 0, fz);
  const panel = cube(glassM.clone(), dh * 2, WALL_H - 0.1, 0.05, dh, (WALL_H - 0.1) / 2, 0, door);
  (panel.material as THREE.MeshStandardMaterial).opacity = 0.4;
  cube(gold, 0.04, 0.35, 0.08, dh * 2 - 0.12, 1.05, 0.05, door); // handle
  cube(gold, 0.12, 0.12, 0.06, dh * 2 - 0.12, 0.85, 0.05, door); // the lock
  root.add(door);
  const rivalSign = new THREE.Mesh(
    new THREE.PlaneGeometry(5, 1.2),
    new THREE.MeshStandardMaterial({
      map: sign('Little Angels ★ 10.0', 'Elite Academy · waitlist only', '#fff8e1', '#c2185b', 768, 180),
      emissive: '#ffffff',
      emissiveIntensity: 0.15,
    }),
  );
  rivalSign.position.set(rox + rW / 2, WALL_H + 1.1, roz + 0.1);
  root.add(rivalSign);
  // A waterfall feature, because of course.
  cube(mat('#b0bec5', 0.3), 1.6, 2.2, 0.2, rox + rW / 2, 1.1, roz + 0.2, root);
  const waterfall = new THREE.Mesh(
    new THREE.PlaneGeometry(1.3, 2.0),
    new THREE.MeshStandardMaterial({
      color: '#7fd3ff',
      transparent: true,
      opacity: 0.75,
      emissive: '#4fc3f7',
      emissiveIntensity: 0.3,
      roughness: 0.1,
    }),
  );
  waterfall.position.set(rox + rW / 2, 1.1, roz + 0.31);
  root.add(waterfall);
  part(cyl, mat('#80deea', 0.1, { transparent: true, opacity: 0.8 }), 0.9, 0.1, 0.4, rox + rW / 2, 0.05, roz + 0.6, root);
  // Perfect gold cribs and a harp (Gerald's).
  for (let i = 0; i < 4; i++) {
    const x = rox + 1.2 + i * 1.8;
    const z = roz + rD - 1.4;
    cube(gold, 1.0, 0.08, 0.7, x, 0.4, z, root);
    cube(mat('#ffffff', 0.9), 0.95, 0.1, 0.65, x, 0.47, z, root);
    for (const sx of [-1, 1]) cube(gold, 0.05, 0.9, 0.05, x + sx * 0.48, 0.45, z, root);
  }
  const harp = new THREE.Group();
  harp.position.set(rox + rW - 0.9, 0, roz + 1.0);
  cube(gold, 0.1, 1.8, 0.1, 0, 0.9, 0, harp);
  cube(gold, 0.8, 0.1, 0.1, 0.35, 1.8, 0, harp);
  for (let i = 0; i < 6; i++) cube(mat('#fff8e1', 0.3), 0.01, 1.4 - i * 0.15, 0.01, 0.12 + i * 0.1, 1.0, 0, harp);
  root.add(harp);
  for (const [px, pz] of [
    [rox + 0.5, roz + 0.5],
    [rox + rW - 0.5, roz + rD - 0.5],
  ]) {
    part(cyl, gold, 0.2, 0.4, 0.2, px, 0.2, pz, root);
    part(sph, mat('#66bb6a', 0.8), 0.4, 0.6, 0.4, px, 0.9, pz, root);
  }

  // Trees and a hedge out front.
  for (const [tx, tz] of [
    [-2, 3],
    [-2.5, 8],
    [26.5, 2],
    [26.8, 7.5],
    [16.4, 12.6],
  ]) {
    part(cyl, mat('#7b5a3a', 0.9), 0.15, 1.6, 0.15, tx, 0.8, tz, root);
    part(sph, mat('#4f8f3a', 0.9), 1.0, 1.1, 1.0, tx, 2.2, tz, root);
    part(sph, mat('#5da343', 0.9), 0.7, 0.8, 0.7, tx + 0.4, 2.8, tz - 0.2, root);
  }
  // A parked minivan (ours, dented).
  const van = new THREE.Group();
  van.position.set(4, 0, m(ROOM.y1) + 4.2);
  cube(mat('#9e9e9e', 0.5, { metalness: 0.3 }), 4, 1.2, 1.8, 0, 0.9, 0, van);
  cube(mat('#90caf9', 0.1), 2.6, 0.55, 1.82, -0.3, 1.45, 0, van);
  for (const wx of [-1.3, 1.3])
    for (const wz of [-0.9, 0.9]) part(cyl, mat('#212121', 0.8), 0.35, 0.25, 0.35, wx, 0.35, wz, van).rotation.x = Math.PI / 2;
  root.add(van);

  // Lights ------------------------------------------------------------------
  const hemi = new THREE.HemisphereLight('#fff4e0', '#8a7a60', 1.0);
  const sun = new THREE.DirectionalLight('#fff0d6', 2.2);
  sun.position.set(6, 18, 14);
  sun.target.position.set(12, 0, 5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -16;
  sc.right = 16;
  sc.top = 12;
  sc.bottom = -12;
  sc.near = 1;
  sc.far = 50;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  root.add(hemi, sun, sun.target);

  const moonHemi = new THREE.HemisphereLight('#4a5a9a', '#101020', 0.6);
  const moon = new THREE.DirectionalLight('#9fb4ff', 0.6);
  moon.position.set(-8, 16, 10);
  const rivalGlow = new THREE.PointLight('#ffd6f0', 25, 14, 1.5);
  rivalGlow.position.set(rox + rW / 2, 2.6, roz + rD / 2);
  root.add(moonHemi, moon, rivalGlow);

  const ourLamps: THREE.PointLight[] = [];
  for (const [lx, lz] of [
    [m(150), m(200)],
    [m(400), m(250)],
  ]) {
    const lamp = new THREE.PointLight('#ffcf8a', 6, 9, 1.6);
    lamp.position.set(lx, 2.3, lz);
    root.add(lamp);
    ourLamps.push(lamp);
  }

  // Sparkles that float around the rival daycare all day.
  const sparkleGeo = new THREE.BufferGeometry();
  const pts = new Float32Array(60 * 3);
  for (let i = 0; i < 60; i++) {
    pts[i * 3] = rox + Math.random() * rW;
    pts[i * 3 + 1] = 0.5 + Math.random() * 2.5;
    pts[i * 3 + 2] = roz + Math.random() * rD;
  }
  sparkleGeo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
  const sparkles = new THREE.Points(
    sparkleGeo,
    new THREE.PointsMaterial({ color: '#fff6a8', size: 0.08, transparent: true, opacity: 0.9 }),
  );
  root.add(sparkles);

  return {
    root,
    phoneHandset: handset,
    mobiles,
    rivalWindowGlass,
    frontGlass,
    frontShards,
    rivalDoor: door,
    shards,
    waterfall,
    dayLights: [hemi, sun],
    nightLights: [moonHemi, moon, rivalGlow],
    ourLamps,
    looks: {
      floor: floor.material as THREE.MeshStandardMaterial,
      floorTex,
      rug: rug.material as THREE.MeshStandardMaterial,
      rugTex,
      walls: [paper, paperSide],
      wallTex,
    },
    sparkles,
    stoveGlow,
  };
}

export { CRATE };

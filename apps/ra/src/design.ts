// The design lab (/design/): one building at a time, for trying out a new
// look for it. At the top, the building as the game draws it now beside the
// new design (in your color and the enemy's); below, a corner of a base with
// other buildings and units round it, as the game would show it, once with
// the current look and once with the new one.
//
// Designs on the table live in v2/sprites.ts (BUILDING_DESIGNS). Units can be
// added the same way: a design is shown beside the other units.
import './testnav';
import './showcase.css';
import './design.css';
import { ART, RGB, dirIndex, fbm, hash2, hex, shade } from './gfx';
import { BUILDING_DESIGNS, BuildingDesign, BuildingKind, DIRS, FACTIONS, NEUTRAL_F, V2BuildingArt, V2FactionArt, factionOf, makeBuilding, makeBuildingDesign, makeDish, makeFactionArt } from './v2/sprites';
import { StackSprite, drawSprite, toScreen } from './v2/stack';

// Every building, in the order of the units page.
const BUILDINGS: { kind: BuildingKind; name: string }[] = [
  { kind: 'yard', name: 'Construction yard' },
  { kind: 'power', name: 'Power plant' },
  { kind: 'barracks', name: 'Barracks' },
  { kind: 'refinery', name: 'Ore refinery' },
  { kind: 'silo', name: 'Ore silo' },
  { kind: 'factory', name: 'Vehicle works' },
  { kind: 'radar', name: 'Air command' },
  { kind: 'helipad', name: 'Helipad' },
  { kind: 'lab', name: 'Tech lab' },
  { kind: 'uplink', name: 'Satellite uplink' },
  { kind: 'depot', name: 'Service depot' },
  { kind: 'navy', name: 'Naval yard' },
  { kind: 'wall', name: 'Wall' },
  { kind: 'pillbox', name: 'Pillbox' },
  { kind: 'tower', name: 'Turret' },
  { kind: 'aa', name: 'Skyguard battery' },
  { kind: 'prism', name: 'Lumen tower' },
  { kind: 'derrick', name: 'Tech oil derrick' },
];
const nameOf = (k: BuildingKind) => BUILDINGS.find((b) => b.kind === k)?.name ?? k;

// ---------- The ground: plain grass in the game's greens ----------

const GRASS = ['#22391b', '#284320', '#2f4d24', '#365628', '#3d5f2d', '#466833'].map(hex);
const grassCache = new Map<string, HTMLCanvasElement>();
function grass(w: number, h: number, seed: number): HTMLCanvasElement {
  const key = `${w}x${h}:${seed}`;
  const hit = grassCache.get(key);
  if (hit) return hit;
  const W = Math.ceil(w * ART);
  const H = Math.ceil(h * ART);
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d')!;
  const img = c.createImageData(W, H);
  const d = img.data;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const px = x / ART;
      const py = y / ART;
      const patch = fbm(px / 36, py / 36, seed + 11, 3);
      const tone = fbm(px / 12, py / 12, seed + 12, 2);
      const rnd = hash2(x, y, seed);
      const cell = (hash2(x >> 1, y >> 1, seed + 2) - 0.5) * 1.3;
      const gi = Math.max(0, Math.min(GRASS.length - 1, Math.floor((patch * 0.7 + tone * 0.3) * 6.4 - 0.2 + cell + (rnd - 0.5) * 1.2)));
      let col: RGB = GRASS[gi];
      if (hash2(x, y, seed + 26) < 0.02) col = shade(col, -0.2);
      const i = (y * W + x) * 4;
      d[i] = col[0];
      d[i + 1] = col[1];
      d[i + 2] = col[2];
      d[i + 3] = 255;
    }
  c.putImageData(img, 0, 0);
  grassCache.set(key, cv);
  return cv;
}

// ---------- Drawing one building on its patch of grass ----------

// The painted part of a sprite, in map pixels from the left and top of its picture.
function boundsOf(spr: StackSprite): { x0: number; y0: number; x1: number; y1: number } {
  const { width: W, height: H } = spr.img;
  const d = spr.img.getContext('2d')!.getImageData(0, 0, W, H).data;
  let x0 = W, y0 = H, x1 = 0, y1 = 0;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (d[(y * W + x) * 4 + 3] > 8) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  return x1 < x0 ? { x0: 0, y0: 0, x1: spr.w, y1: spr.h } : { x0: x0 / ART, y0: y0 / ART, x1: (x1 + 1) / ART, y1: (y1 + 1) / ART };
}

interface Extras {
  arts: V2FactionArt[];
  dish: StackSprite[];
}

const PAD = 6;

// A building as it stands in the game: with its radar dish or gun on top.
function figure(kind: BuildingKind, b: V2BuildingArt, fi: number, ex: Extras, label: string, seed: number, scale: number): HTMLElement {
  const bb = boundsOf(b.spr);
  const w = Math.ceil(bb.x1 - bb.x0 + PAD * 2);
  const h = Math.ceil(bb.y1 - bb.y0 + PAD * 2);
  const cv = document.createElement('canvas');
  cv.width = w * ART;
  cv.height = h * ART;
  cv.style.width = `${w * scale}px`;
  const c = cv.getContext('2d')!;
  c.imageSmoothingEnabled = false;
  c.drawImage(grass(w, h, seed), 0, 0);
  c.setTransform(ART, 0, 0, ART, 0, 0);
  // the ground origin, so the painted part sits PAD in from the edges
  const ox = PAD + b.spr.cx - bb.x0;
  const oy = PAD + b.spr.cy - bb.y0;
  const blit = (spr: StackSprite, wx: number, wy: number, z: number) => {
    const [sx, sy] = toScreen(wx, wy, z);
    drawSprite(c, spr.img, spr, ox + sx, oy + sy);
  };
  blit(b.spr, 0, 0, 0);
  const art = ex.arts[Math.max(0, fi)];
  const p = b.fx[0];
  if (kind === 'radar' && p) blit(ex.dish[2], p.x, p.y, p.z - 3);
  const gun = kind === 'tower' ? art.towerGun : kind === 'aa' ? art.aaGun : null;
  if (gun && p) blit(gun[dirIndex(Math.PI * 0.75, DIRS)], p.x, p.y, p.z);
  const fig = document.createElement('figure');
  fig.append(cv);
  const cap = document.createElement('figcaption');
  cap.textContent = label;
  fig.append(cap);
  return fig;
}

// ---------- A base, as it stands in the game ----------

// Where things stand in the base scene, in world units round the picked
// building, which is always in the middle. Buildings first, then units.
const BASE: { kind: BuildingKind; u: number; v: number }[] = [
  { kind: 'power', u: -34, v: -62 },
  { kind: 'silo', u: -66, v: -28 },
  { kind: 'refinery', u: 44, v: -60 },
  { kind: 'factory', u: -78, v: 28 },
  { kind: 'barracks', u: 66, v: 6 },
  { kind: 'tower', u: 46, v: 66 },
  { kind: 'pillbox', u: -22, v: 70 },
];
type UnitPick = (a: V2FactionArt) => StackSprite[][] | StackSprite[];
const UNITS: { pick: UnitPick; top?: (a: V2FactionArt) => StackSprite[]; u: number; v: number; a: number; dirs?: number }[] = [
  { pick: (a) => a.lightTank, top: (a) => a.lightTurret, u: 30, v: 32, a: Math.PI * 0.6 },
  { pick: (a) => a.lightTank, top: (a) => a.lightTurret, u: 46, v: 40, a: Math.PI * 0.55 },
  { pick: (a) => a.heavyTank, top: (a) => a.heavyTurret, u: 8, v: 44, a: Math.PI * 0.5 },
  { pick: (a) => a.haulerLoad[2], u: 74, v: -30, a: Math.PI * 0.85 },
  { pick: (a) => a.buggy, u: -36, v: 34, a: Math.PI * 0.2 },
  { pick: (a) => a.infantry[0], u: 84, v: 30, a: Math.PI * 0.7, dirs: 16 },
  { pick: (a) => a.infantry[0], u: 79, v: 34, a: Math.PI * 0.7, dirs: 16 },
  { pick: (a) => a.rocket[0], u: 88, v: 36, a: Math.PI * 0.7, dirs: 16 },
  { pick: (a) => a.infantry[0], u: 82, v: 41, a: Math.PI * 0.7, dirs: 16 },
];
const SCENE_W = 300;
const SCENE_H = 178;
const [SCENE_OX, SCENE_OY] = [156, 94]; // where the picked building's middle is drawn

function baseScene(kind: BuildingKind, picked: V2BuildingArt, label: string): HTMLElement {
  const cv = document.createElement('canvas');
  cv.width = SCENE_W * ART;
  cv.height = SCENE_H * ART;
  cv.className = 'scene';
  const c = cv.getContext('2d')!;
  c.imageSmoothingEnabled = false;
  c.drawImage(grass(SCENE_W, SCENE_H, 13), 0, 0);
  c.setTransform(ART, 0, 0, ART, 0, 0);
  const art = ex.arts[0];
  const items: { k: number; draw: () => void }[] = [];
  const blit = (spr: StackSprite, u: number, v: number, z = 0) => {
    const [sx, sy] = toScreen(u, v, z);
    drawSprite(c, spr.img, spr, SCENE_OX + sx, SCENE_OY + sy);
  };
  const building = (k: BuildingKind, b: V2BuildingArt, u: number, v: number) =>
    items.push({
      k: u + v,
      draw: () => {
        blit(b.spr, u, v);
        const p = b.fx[0];
        const gun = k === 'tower' ? art.towerGun : k === 'aa' ? art.aaGun : null;
        if (gun && p) blit(gun[dirIndex(Math.PI * 0.6, DIRS)], u + p.x, v + p.y, p.z);
        if (k === 'radar' && p) blit(ex.dish[2], u + p.x, v + p.y, p.z - 3);
      },
    });
  building(kind, picked, 0, 0);
  for (const o of BASE) if (o.kind !== kind) building(o.kind, currentOf(o.kind), o.u, o.v);
  for (const o of UNITS) {
    const set = o.pick(art) as StackSprite[];
    const di = dirIndex(o.a, o.dirs ?? DIRS);
    items.push({
      k: o.u + o.v,
      draw: () => {
        blit(set[di], o.u, o.v);
        if (o.top) blit(o.top(art)[di], o.u - Math.cos(o.a) * 1.2, o.v - Math.sin(o.a) * 1.2);
      },
    });
  }
  // back to front, as the game draws them
  items.sort((a, b) => a.k - b.k);
  for (const it of items) it.draw();
  const fig = document.createElement('figure');
  fig.append(cv);
  const cap = document.createElement('figcaption');
  cap.textContent = label;
  fig.append(cap);
  return fig;
}

// ---------- The page ----------

const status = document.querySelector<HTMLParagraphElement>('#status')!;
const pick = document.querySelector<HTMLSelectElement>('#pick')!;
const focus = document.querySelector<HTMLElement>('#focus')!;
const sceneOld = document.querySelector<HTMLElement>('#sceneOld')!;
const sceneNew = document.querySelector<HTMLElement>('#sceneNew')!;
const later = () => new Promise<void>((r) => setTimeout(r, 0));
const big = () => (window.matchMedia('(min-width: 900px)').matches ? 3 : 2);

let ex: Extras;
const current = new Map<BuildingKind, V2BuildingArt>();
const currentOf = (kind: BuildingKind) => {
  let b = current.get(kind);
  if (!b) current.set(kind, (b = makeBuilding(kind, factionOf(kind === 'derrick' ? NEUTRAL_F : 0))));
  return b;
};

async function show(d: BuildingDesign): Promise<void> {
  status.hidden = false;
  status.textContent = 'Drawing…';
  focus.replaceChildren();
  sceneOld.replaceChildren();
  sceneNew.replaceChildren();
  await later();
  // the building on its own: now, the new design, and the new design in the enemy's color
  const head = document.createElement('div');
  head.className = 'head';
  const h3 = document.createElement('h3');
  h3.textContent = `${nameOf(d.kind)}: ${d.name}`;
  const p = document.createElement('p');
  p.textContent = d.note;
  head.append(h3, p);
  const strip = document.createElement('div');
  strip.className = 'strip';
  const neu = makeBuildingDesign(d, FACTIONS[0]);
  strip.append(
    figure(d.kind, currentOf(d.kind), 0, ex, 'Current', 5, big()),
    figure(d.kind, neu, 0, ex, 'New', 5, big()),
    figure(d.kind, makeBuildingDesign(d, FACTIONS[1]), 1, ex, 'New, enemy', 5, big()),
  );
  focus.append(head, strip);
  // and in a base, as it would stand in the game, twice: as it is now, and with the new design
  sceneOld.replaceChildren(baseScene(d.kind, currentOf(d.kind), 'Current'));
  await later();
  sceneNew.replaceChildren(baseScene(d.kind, neu, 'New design'));
  status.hidden = true;
}

async function main(): Promise<void> {
  await later(); // let "Drawing…" show first
  ex = { arts: FACTIONS.slice(0, 2).map(makeFactionArt), dish: makeDish() };
  for (const d of BUILDING_DESIGNS) {
    const o = document.createElement('option');
    o.value = d.kind;
    o.textContent = nameOf(d.kind);
    pick.append(o);
  }
  const want = new URLSearchParams(location.search).get('b');
  const first = BUILDING_DESIGNS.find((d) => d.kind === want) ?? BUILDING_DESIGNS[0];
  pick.value = first.kind;
  pick.addEventListener('change', () => {
    const d = BUILDING_DESIGNS.find((x) => x.kind === pick.value);
    if (!d) return;
    history.replaceState(null, '', `?b=${d.kind}`);
    void show(d);
  });
  await show(first);
}

main();

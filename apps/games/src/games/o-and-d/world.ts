// The O&D town map: a grid of roads with blocks between them. Pure data, no DOM.
import { FULL_W, GATE_X, MAP_H, TS } from './data';

export const T = {
  grass: 0,
  road: 1,
  walk: 2, // sidewalk
  building: 3, // solid
  course: 4, // breakout course floor
  fence: 5, // solid
  gate: 6, // solid until the Far Side opens
  cells: 7, // jail cells (solid, stealers sit inside)
  tree: 8, // solid
  wall: 9, // solid
  park: 10,
  gold: 11, // Far Side pavement
} as const;

export const H_ROADS = [4, 16, 28, 40];
export const V_ROADS = [3, 15, 27, 39, 51, 68, 80, 92, 104];

export interface Building {
  x: number; y: number; w: number; h: number; // tiles
  name: string;
  roof: string;
  wall: string;
  far: boolean;
}

export interface Spot { x: number; y: number } // pixels

export class World {
  w = FULL_W;
  h = MAP_H;
  tiles = new Uint8Array(FULL_W * MAP_H);
  buildings: Building[] = [];
  gateOpen = false;
  policeDoor: Spot = { x: 0, y: 0 };
  courseDoor: Spot = { x: 0, y: 0 };
  home: Spot = { x: 0, y: 0 };
  /** Course area in tiles (inclusive). */
  course = { x0: 29, y0: 30, x1: 38, y1: 39 };
  flags: Spot[] = [];
  lights: { x: number; y: number; ang: number; speed: number }[] = [];
  cellSlots: Spot[] = [];
  roadTiles: number[] = [];

  constructor() {
    this.build();
  }

  idx(x: number, y: number) { return y * this.w + x; }
  get(x: number, y: number) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return T.wall;
    return this.tiles[this.idx(x, y)];
  }
  set(x: number, y: number, t: number) {
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.tiles[this.idx(x, y)] = t;
  }

  solidTile(t: number) {
    return t === T.building || t === T.fence || t === T.cells || t === T.tree || t === T.wall || (t === T.gate && !this.gateOpen);
  }
  solidAt(px: number, py: number) {
    return this.solidTile(this.get(Math.floor(px / TS), Math.floor(py / TS)));
  }
  /** True if a circle at (x, y) overlaps anything solid. */
  blocked(x: number, y: number, r: number) {
    const x0 = Math.floor((x - r) / TS), x1 = Math.floor((x + r) / TS);
    const y0 = Math.floor((y - r) / TS), y1 = Math.floor((y + r) / TS);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      if (this.solidTile(this.get(tx, ty))) return true;
    }
    return false;
  }
  isFar(px: number) { return px >= (GATE_X + 2) * TS; }
  inCourse(px: number, py: number) {
    const c = this.course;
    return px > (c.x0 + 1) * TS && px < c.x1 * TS && py > (c.y0 + 1) * TS && py < c.y1 * TS;
  }

  openGate() {
    this.gateOpen = true;
  }

  /** A random road tile centre that's reachable right now. */
  randomRoad(rand: () => number, farOk: boolean): Spot {
    for (let i = 0; i < 40; i++) {
      const k = this.roadTiles[Math.floor(rand() * this.roadTiles.length)];
      const x = k % this.w, y = Math.floor(k / this.w);
      if (!farOk && x >= GATE_X) continue;
      return { x: (x + 0.5) * TS, y: (y + 0.5) * TS };
    }
    return { x: (3.5) * TS, y: (16.5) * TS };
  }

  /** Edge-of-map road ends where stealers come in and run off to. */
  exits(): Spot[] {
    const out: Spot[] = [];
    for (const y of H_ROADS) out.push({ x: 0.6 * TS, y: (y + 1) * TS });
    for (const x of V_ROADS) {
      if (x >= GATE_X && !this.gateOpen) continue;
      out.push({ x: (x + 1) * TS, y: 0.6 * TS });
      out.push({ x: (x + 1) * TS, y: (this.h - 0.6) * TS });
    }
    if (this.gateOpen) for (const y of H_ROADS) out.push({ x: (this.w - 0.6) * TS, y: (y + 1) * TS });
    return out;
  }

  private build() {
    const W = this.w, H = this.h;
    this.tiles.fill(T.grass);
    // roads
    for (const y of H_ROADS) for (let x = 0; x < W; x++) { this.set(x, y, T.road); this.set(x, y + 1, T.road); }
    for (const x of V_ROADS) for (let y = 0; y < H; y++) { this.set(x, y, T.road); this.set(x + 1, y, T.road); }
    // wall + gate between town and the Far Side
    for (let y = 0; y < H; y++) for (const x of [GATE_X, GATE_X + 1]) {
      this.set(x, y, this.get(x, y) === T.road ? T.gate : T.wall);
    }

    // blocks between roads
    const xs = [-2, ...V_ROADS, W];
    const ys = [-2, ...H_ROADS, H];
    const palette = [
      ['#c0583f', '#f2dcc0'], ['#4f7fbf', '#e8eef7'], ['#7a5a9e', '#efe3f7'], ['#3f9a6a', '#e3f2e8'],
      ['#c99a2e', '#fbf0d2'], ['#9e4a6a', '#f7e3ec'], ['#5a6a7a', '#e9eef2'],
    ];
    const names = ['House', 'Pizza', 'Toy Shop', 'House', 'Bakery', 'House', 'Bike Shop', 'Diner', 'House', 'Arcade', 'House', 'Market'];
    const xRanges: [number, number][] = [];
    for (let i = 0; i < xs.length - 1; i++) {
      const x0 = xs[i] + 2, x1 = xs[i + 1] - 1;
      if (x0 < GATE_X && x1 >= GATE_X) { xRanges.push([x0, GATE_X - 1]); xRanges.push([GATE_X + 2, x1]); }
      else xRanges.push([x0, x1]);
    }
    let n = 0;
    for (let j = 0; j < ys.length - 1; j++) for (const [x0, x1] of xRanges) {
      const y0 = Math.max(0, ys[j] + 2), y1 = ys[j + 1] - 1;
      if (x1 - x0 < 4 || y1 - y0 < 3) {
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (this.get(x, y) === T.grass && (x * 3 + y * 5) % 7 === 0) this.set(x, y, T.tree);
        continue;
      }
      const far = x0 >= GATE_X;
      // sidewalk ring
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const edge = x === x0 || x === x1 || y === y0 || y === y1;
        this.set(x, y, edge ? T.walk : far ? T.gold : T.grass);
      }
      const key = `${x0},${y0}`;
      if (key === '5,18') { // Home
        this.addBuilding(7, 20, 5, 4, 'Home', '#d9773a', '#fff1dc', false);
        this.home = { x: 9.5 * TS, y: 25 * TS };
        for (const t of [[6, 26], [12, 26], [13, 20]]) this.set(t[0], t[1], T.tree);
      } else if (key === '17,18') { // Police Station
        this.addBuilding(18, 19, 8, 5, 'Police Station', '#2d4f8f', '#dfe8f7', false);
        this.policeDoor = { x: 22 * TS, y: 24.6 * TS };
      } else if (key === '29,18') { // Jail
        this.addBuilding(30, 19, 8, 3, 'Jail', '#5a5a66', '#cfcfd6', false);
        for (let y = 22; y <= 25; y++) for (let x = 30; x <= 37; x++) this.set(x, y, T.cells);
        for (let i = 0; i < 8; i++) this.cellSlots.push({ x: (30.5 + i) * TS, y: (i % 2 ? 24.3 : 23.2) * TS });
      } else if (key === '29,30') { // Breakout course
        const c = this.course;
        for (let y = c.y0; y <= c.y1; y++) for (let x = c.x0; x <= c.x1; x++) {
          const edge = x === c.x0 || x === c.x1 || y === c.y0 || y === c.y1;
          this.set(x, y, edge ? T.fence : T.course);
        }
        this.set(33, c.y0, T.course); this.set(34, c.y0, T.course);
        this.courseDoor = { x: 34 * TS, y: (c.y0 + 0.5) * TS };
        // a few hurdles to weave around
        for (const [x, y] of [[31, 33], [32, 33], [35, 35], [36, 35], [31, 37], [34, 37]]) this.set(x, y, T.fence);
        this.flags = [[36.5, 32], [31, 34.6], [36.5, 34], [37, 37.5], [32.5, 38], [30.6, 36]].map(([x, y]) => ({ x: x * TS, y: y * TS }));
        this.lights = [
          { x: 33.5 * TS, y: 35.8 * TS, ang: 0, speed: 1.1 },
          { x: 30.5 * TS, y: 38.3 * TS, ang: -0.8, speed: -0.9 },
        ];
      } else if (key === '41,18' || key === '17,30') { // parks
        for (let y = y0 + 1; y < y1; y++) for (let x = x0 + 1; x < x1; x++) {
          this.set(x, y, T.park);
          if ((x * 7 + y * 13) % 11 === 0) this.set(x, y, T.tree);
        }
      } else if (far) {
        const fnames = ['Gold Bank', 'Mansion', 'Jewels', 'Mansion', 'Gold Tower', 'Casino', 'Mansion'];
        this.addBuilding(x0 + 2, y0 + 2, x1 - x0 - 3, y1 - y0 - 4, fnames[n % fnames.length], '#c9a227', '#fff6cf', true);
        n++;
      } else {
        const [roof, wall] = palette[n % palette.length];
        this.addBuilding(x0 + 2, y0 + 2, x1 - x0 - 3, y1 - y0 - 4, names[n % names.length], roof, wall, false);
        if ((x0 + y0) % 3 === 0) this.set(x0 + 1, y1 - 1, T.tree);
        n++;
      }
    }
    for (let i = 0; i < this.tiles.length; i++) if (this.tiles[i] === T.road) this.roadTiles.push(i);
  }

  private addBuilding(x: number, y: number, w: number, h: number, name: string, roof: string, wall: string, far: boolean) {
    if (w < 1 || h < 1) return;
    for (let ty = y; ty < y + h; ty++) for (let tx = x; tx < x + w; tx++) this.set(tx, ty, T.building);
    this.buildings.push({ x, y, w, h, name, roof, wall, far });
  }
}

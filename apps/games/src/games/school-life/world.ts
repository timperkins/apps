// The school: one big floor made of 2 m tiles. Rooms, halls, doors, lockers and the furniture you can use.
// Tim's page: "the whole game you are only in the school" and "the school should be big".

export const TILE = 2;
export const W = 64;
export const H = 48;
export const WALL_H = 4.6;

export interface Room { id: string; name: string; x0: number; y0: number; x1: number; y1: number; floor: string; wall: string; hall?: boolean }
export const ROOMS: Room[] = [
  { id: 'hall', name: 'Main Hall', x0: 1, y0: 21, x1: 62, y1: 24, floor: 'hall', wall: '#f0e3c4', hall: true },
  { id: 'hall', name: 'West Hall', x0: 17, y0: 1, x1: 19, y1: 46, floor: 'hall', wall: '#f0e3c4', hall: true },
  { id: 'hall', name: 'East Hall', x0: 44, y0: 1, x1: 46, y1: 46, floor: 'hall', wall: '#f0e3c4', hall: true },
  { id: 'hall', name: 'Lower Hall', x0: 20, y0: 32, x1: 43, y1: 33, floor: 'hall', wall: '#f0e3c4', hall: true },
  { id: 'library', name: 'Library', x0: 1, y0: 1, x1: 15, y1: 19, floor: 'carpet', wall: '#c9a27a' },
  { id: 'reading', name: 'Reading', x0: 21, y0: 1, x1: 26, y1: 19, floor: 'class', wall: '#bfe0c9' },
  { id: 'math', name: 'Math', x0: 28, y0: 1, x1: 34, y1: 19, floor: 'class', wall: '#c9d8f2' },
  { id: 'spelling', name: 'Spelling', x0: 36, y0: 1, x1: 42, y1: 19, floor: 'class', wall: '#f2d6c9' },
  { id: 'gym', name: 'Gym', x0: 48, y0: 1, x1: 62, y1: 19, floor: 'wood', wall: '#d8dde6' },
  { id: 'office', name: "Principal's Office", x0: 1, y0: 26, x1: 7, y1: 33, floor: 'carpet2', wall: '#c8b8e0' },
  { id: 'nurse', name: 'Nurse', x0: 9, y0: 26, x1: 15, y1: 33, floor: 'tile', wall: '#e6f4ff' },
  { id: 'detention', name: 'Detention', x0: 1, y0: 35, x1: 7, y1: 46, floor: 'grey', wall: '#9aa0aa' },
  { id: 'lobby', name: 'Front Lobby', x0: 9, y0: 35, x1: 15, y1: 46, floor: 'lobby', wall: '#e8d2a0' },
  { id: 'art', name: 'Art', x0: 21, y0: 26, x1: 25, y1: 30, floor: 'class', wall: '#ffe08a' },
  { id: 'music', name: 'Music', x0: 27, y0: 26, x1: 32, y1: 30, floor: 'wood', wall: '#e0c8ff' },
  { id: 'store', name: 'School Store', x0: 34, y0: 26, x1: 37, y1: 30, floor: 'tile', wall: '#bdf0c0' },
  { id: 'science', name: 'Science', x0: 39, y0: 26, x1: 42, y1: 30, floor: 'tile', wall: '#c4f0ec' },
  { id: 'cafeteria', name: 'Cafeteria', x0: 21, y0: 35, x1: 36, y1: 46, floor: 'cafe', wall: '#ffd6a6' },
  { id: 'bathroom', name: 'Bathroom', x0: 48, y0: 26, x1: 54, y1: 33, floor: 'tile', wall: '#cfe8f5' },
  { id: 'lounge', name: "Teachers' Lounge", x0: 56, y0: 26, x1: 62, y1: 33, floor: 'carpet2', wall: '#e8c9a8' },
  { id: 'auditorium', name: 'Auditorium', x0: 48, y0: 35, x1: 62, y1: 46, floor: 'carpet', wall: '#7a3a4a' },
];
/** Your tiny room, dug with the pickaxe behind the cracked cafeteria wall. */
export const SECRET: Room = { id: 'secret', name: 'Your Tiny Room', x0: 38, y0: 38, x1: 41, y1: 42, floor: 'rug', wall: '#8a6a4a' };
export const CRACK = { x: 37, y: 40 }; // the wall tile you dig through

const DOORS: [number, number][] = [
  [8, 20], [16, 10], [23, 20], [31, 20], [39, 20], [54, 20], [55, 20], [47, 10],
  [4, 25], [12, 25], [8, 40], [16, 40], [22, 31], [29, 31], [35, 31], [41, 31], [28, 34], [29, 34],
  [51, 25], [59, 25], [47, 40], [47, 41], [16, 22], [20, 28],
];
/** The front doors are on the outside wall and stay locked: the whole game is in the school. */
export const FRONT_DOORS = { x0: 11, x1: 13, y: 47 };
/** Room names shown over these doors. */
export const DOOR_SIGNS: { x: number; y: number; room: string }[] = [
  { x: 8, y: 20, room: 'library' }, { x: 23, y: 20, room: 'reading' }, { x: 31, y: 20, room: 'math' }, { x: 39, y: 20, room: 'spelling' },
  { x: 54.5, y: 20, room: 'gym' }, { x: 4, y: 25, room: 'office' }, { x: 12, y: 25, room: 'nurse' }, { x: 22, y: 31, room: 'art' },
  { x: 29, y: 31, room: 'music' }, { x: 35, y: 31, room: 'store' }, { x: 41, y: 31, room: 'science' }, { x: 28.5, y: 34, room: 'cafeteria' },
  { x: 51, y: 25, room: 'bathroom' }, { x: 59, y: 25, room: 'lounge' }, { x: 47, y: 40.5, room: 'auditorium' }, { x: 16, y: 40, room: 'lobby' },
  { x: 8, y: 40, room: 'detention' },
];

export type PropKind =
  | 'desk' | 'tdesk' | 'board' | 'shelf' | 'table' | 'counter' | 'vending' | 'storecounter' | 'weights' | 'treadmill' | 'hoop'
  | 'bleachers' | 'bench' | 'cot' | 'sink' | 'stall' | 'fountain' | 'beanbag' | 'tv' | 'sofa' | 'plant' | 'trophy' | 'stage' | 'seats'
  | 'piano' | 'easel' | 'labtable' | 'poster' | 'clock' | 'coffee' | 'fridge' | 'rug' | 'lamp' | 'globe' | 'crack' | 'ballrack';
export interface Prop { kind: PropKind; x: number; z: number; rot: number; room: string; w?: number; d?: number; data?: string; block?: boolean }
export interface Locker { x: number; z: number; rot: number; tx: number; ty: number; i: number }

export const tileX = (tx: number) => tx * TILE + TILE / 2;
export const toTile = (v: number) => Math.floor(v / TILE);

export class School {
  /** 0 wall, 1 floor */
  solid = new Uint8Array(W * H);
  /** blocked by furniture */
  block = new Uint8Array(W * H);
  roomAt: (string | null)[] = new Array(W * H).fill(null);
  doors = new Set<number>();
  props: Prop[] = [];
  lockers: Locker[] = [];
  dug = false;
  /** Seats in each classroom (world positions) for the class and the kids in it. */
  seats: Record<string, { x: number; z: number }[]> = {};
  /** Hall points kids wander between. */
  wander: number[] = [];

  constructor(dug: boolean) {
    this.solid.fill(0);
    for (const r of ROOMS) this.carve(r);
    for (const [x, y] of DOORS) { this.solid[y * W + x] = 1; this.doors.add(y * W + x); this.roomAt[y * W + x] = 'hall'; }
    this.makeProps();
    this.makeLockers();
    if (dug) this.dig();
    for (let i = 0; i < W * H; i++) if (this.solid[i] && this.roomAt[i] === 'hall' && !this.block[i]) this.wander.push(i);
  }

  private carve(r: Room) {
    for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) { this.solid[y * W + x] = 1; this.roomAt[y * W + x] = r.id; }
  }

  dig() {
    if (this.dug) return;
    this.dug = true;
    this.carve(SECRET);
    const i = CRACK.y * W + CRACK.x;
    this.solid[i] = 1; this.doors.add(i); this.roomAt[i] = 'secret';
    this.props = this.props.filter((p) => p.kind !== 'crack');
    const cx = tileX(39) + 1, cz = tileX(40);
    this.add('rug', cx, cz, 0, 'secret');
    this.add('beanbag', tileX(39), tileX(38) + 0.4, 0, 'secret');
    this.add('beanbag', tileX(41), tileX(39), -Math.PI / 2, 'secret');
    this.add('beanbag', tileX(39), tileX(42) - 0.3, Math.PI, 'secret');
    this.add('tv', tileX(38) - 0.4, tileX(40), Math.PI / 2, 'secret');
    this.add('fridge', tileX(41) + 0.5, tileX(42) + 0.4, Math.PI, 'secret', true);
    this.add('lamp', tileX(41) + 0.6, tileX(38) - 0.5, 0, 'secret');
  }

  isWall(tx: number, ty: number) {
    if (tx < 0 || ty < 0 || tx >= W || ty >= H) return true;
    return !this.solid[ty * W + tx];
  }
  isBlocked(tx: number, ty: number) {
    return this.isWall(tx, ty) || !!this.block[ty * W + tx];
  }
  roomOf(x: number, z: number) {
    const tx = toTile(x), ty = toTile(z);
    if (tx < 0 || ty < 0 || tx >= W || ty >= H) return null;
    return this.roomAt[ty * W + tx];
  }

  private add(kind: PropKind, x: number, z: number, rot: number, room: string, block = false, extra: Partial<Prop> = {}) {
    const p: Prop = { kind, x, z, rot, room, ...extra };
    this.props.push(p);
    if (block) { p.block = true; this.block[toTile(z) * W + toTile(x)] = 1; }
    return p;
  }

  private makeProps() {
    const R = (id: string) => ROOMS.find((r) => r.id === id)!;
    // classrooms: board at the top, teacher's desk, rows of desks
    for (const id of ['reading', 'math', 'spelling']) {
      const r = R(id);
      const cx = (tileX(r.x0) + tileX(r.x1)) / 2;
      this.add('board', cx, tileX(r.y0) - 0.95, 0, id, false, { data: id });
      this.add('tdesk', cx, tileX(r.y0 + 2), 0, id, true);
      this.add('globe', tileX(r.x1) - 0.2, tileX(r.y0) + 0.2, 0, id);
      this.seats[id] = [];
      for (let row = 0; row < 4; row++) for (let col = 0; col < 3; col++) {
        const x = tileX(r.x0) + 1 + col * ((tileX(r.x1) - tileX(r.x0) - 2) / 2);
        const z = tileX(r.y0 + 5) + row * 3.2;
        this.add('desk', x, z, 0, id);
        this.seats[id].push({ x, z: z + 0.7 });
      }
      this.add('poster', tileX(r.x0) - 0.95, tileX(r.y0 + 8), Math.PI / 2, id, false, { data: id === 'reading' ? 'READ!' : id === 'math' ? '2+2=4' : 'A B C' });
      this.add('poster', tileX(r.x1) + 0.95, tileX(r.y0 + 12), -Math.PI / 2, id, false, { data: id === 'reading' ? 'RULES' : 'BE KIND' });
      this.add('clock', tileX(r.x0) - 0.95, tileX(r.y0 + 3), Math.PI / 2, id);
      this.add('plant', tileX(r.x0) - 0.2, tileX(r.y1) + 0.2, 0, id);
      this.add('shelf', tileX(r.x1) - 0.1, tileX(r.y1) - 0.2, -Math.PI / 2, id, true);
    }
    // library
    {
      const r = R('library');
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) this.add('shelf', tileX(r.x0 + 2 + j * 6), tileX(r.y0 + 2 + i * 4), 0, 'library', true, { w: 3 });
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) this.add('shelf', tileX(r.x0 + 4 + j * 6), tileX(r.y0 + 2 + i * 4), 0, 'library', true, { w: 3 });
      this.add('table', tileX(4), tileX(17), 0, 'library', true);
      this.add('table', tileX(11), tileX(17), 0, 'library', true);
      this.add('beanbag', tileX(14), tileX(18), 0, 'library');
      this.add('beanbag', tileX(2), tileX(18) + 0.4, 0.5, 'library');
      this.add('plant', tileX(15) + 0.4, tileX(1) - 0.3, 0, 'library');
      this.add('globe', tileX(8), tileX(18), 0, 'library');
    }
    // gym
    {
      const r = R('gym');
      this.add('hoop', tileX(55) + 1, tileX(r.y0) - 0.6, 0, 'gym');
      this.add('hoop', tileX(55) + 1, tileX(r.y1) + 0.6, Math.PI, 'gym');
      this.add('bleachers', tileX(r.x1) - 2.6, tileX(10), -Math.PI / 2, 'gym');
      for (let y = 8; y <= 12; y++) { this.block[y * W + 61] = 1; this.block[y * W + 62] = 1; }
      for (let i = 0; i < 3; i++) this.add('weights', tileX(49), tileX(3 + i * 2), Math.PI / 2, 'gym', true);
      for (let i = 0; i < 2; i++) this.add('treadmill', tileX(49), tileX(14 + i * 2), Math.PI / 2, 'gym', true);
      this.add('ballrack', tileX(r.x1 - 1), tileX(2), 0, 'gym', true);
      this.add('clock', tileX(r.x1) + 0.95, tileX(4), -Math.PI / 2, 'gym');
      this.add('trophy', tileX(r.x1) - 0.3, tileX(18), -Math.PI / 2, 'gym', true);
    }
    // cafeteria
    {
      const r = R('cafeteria');
      this.add('counter', tileX(28) + 1, tileX(r.y1) - 0.1, Math.PI, 'cafeteria', false, { w: 6 });
      for (let x = 25; x <= 32; x++) this.block[r.y1 * W + x] = 1;
      for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) this.add('table', tileX(23 + i * 5) + 1, tileX(37 + j * 4), 0, 'cafeteria', false, { w: 2.4 });
      for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { const tx = 23 + i * 5, ty = 37 + j * 4; this.block[ty * W + tx] = 1; this.block[ty * W + tx + 1] = 1; }
      this.add('vending', tileX(r.x0), tileX(r.y0), 0, 'cafeteria', true);
      this.add('vending', tileX(r.x0 + 1), tileX(r.y0), 0, 'cafeteria', true);
      this.add('crack', tileX(CRACK.x) - 0.96, tileX(CRACK.y), -Math.PI / 2, 'cafeteria');
      this.add('poster', tileX(r.x0) - 0.95, tileX(42), Math.PI / 2, 'cafeteria', false, { data: 'EAT!' });
      this.add('clock', tileX(r.x1) + 0.95, tileX(36), -Math.PI / 2, 'cafeteria');
    }
    // halls: vending machine, fountains, trophy case, benches
    this.add('vending', tileX(45), tileX(1), 0, 'hall', true);
    this.add('fountain', tileX(17) - 0.6, tileX(16), Math.PI / 2, 'hall');
    this.add('fountain', tileX(46) + 0.6, tileX(30), -Math.PI / 2, 'hall');
    this.add('trophy', tileX(31), tileX(24) + 0.6, Math.PI, 'hall', true);
    this.add('bench', tileX(19) + 0.3, tileX(6), -Math.PI / 2, 'hall');
    this.add('bench', tileX(44) - 0.3, tileX(14), Math.PI / 2, 'hall');
    this.add('bench', tileX(36), tileX(33) + 0.3, Math.PI, 'hall');
    this.add('plant', tileX(1), tileX(21), 0, 'hall');
    this.add('plant', tileX(62), tileX(24), 0, 'hall');
    for (const x of [6, 26, 40, 58]) this.add('clock', tileX(x), tileX(21) - 0.95, 0, 'hall');
    this.add('poster', tileX(17) - 0.95, tileX(36), Math.PI / 2, 'hall', false, { data: 'FIELD DAY!' });
    this.add('poster', tileX(46) + 0.95, tileX(8), -Math.PI / 2, 'hall', false, { data: 'NO RUNNING' });
    // office, nurse, detention, lobby
    this.add('tdesk', tileX(4), tileX(28), 0, 'office', true);
    this.add('plant', tileX(1), tileX(26), 0, 'office');
    this.add('shelf', tileX(7), tileX(32), -Math.PI / 2, 'office', true);
    this.add('trophy', tileX(1) + 0.1, tileX(31), Math.PI / 2, 'office', true);
    for (let i = 0; i < 3; i++) this.add('cot', tileX(14), tileX(27 + i * 2) + 0.4, -Math.PI / 2, 'nurse', true);
    this.add('tdesk', tileX(10), tileX(28), Math.PI / 2, 'nurse', true);
    this.add('sink', tileX(9) - 0.4, tileX(32), Math.PI / 2, 'nurse');
    for (let row = 0; row < 3; row++) for (let col = 0; col < 2; col++) this.add('desk', tileX(2 + col * 3) + 1, tileX(38 + row * 3), 0, 'detention');
    this.add('tdesk', tileX(4), tileX(36), 0, 'detention', true);
    this.add('clock', tileX(1) - 0.95, tileX(37), Math.PI / 2, 'detention');
    this.add('poster', tileX(7) + 0.95, tileX(44), -Math.PI / 2, 'detention', false, { data: 'THINK!' });
    this.add('trophy', tileX(9) + 0.2, tileX(36), Math.PI / 2, 'lobby', true);
    this.add('sofa', tileX(15) - 0.3, tileX(43), -Math.PI / 2, 'lobby');
    this.add('plant', tileX(9), tileX(46), 0, 'lobby');
    this.add('plant', tileX(15), tileX(46), 0, 'lobby');
    this.add('rug', tileX(12), tileX(43), 0, 'lobby');
    // art, music, store, science
    for (let i = 0; i < 3; i++) this.add('easel', tileX(22 + i * 1.5), tileX(28), 0, 'art');
    this.add('tdesk', tileX(23), tileX(26), 0, 'art', true);
    this.add('piano', tileX(28), tileX(26) - 0.2, 0, 'music', true);
    for (let i = 0; i < 4; i++) this.add('desk', tileX(28 + i), tileX(29), 0, 'music');
    this.add('storecounter', tileX(35) + 1, tileX(27), 0, 'store', false, { w: 3 });
    this.block[27 * W + 35] = 1; this.block[27 * W + 36] = 1;
    this.add('shelf', tileX(34), tileX(26) - 0.3, 0, 'store', true);
    this.add('shelf', tileX(37), tileX(26) - 0.3, 0, 'store', true);
    this.add('labtable', tileX(40) + 1, tileX(28), 0, 'science', true);
    this.block[28 * W + 41] = 1;
    this.add('tdesk', tileX(40), tileX(26), 0, 'science', true);
    // bathroom
    for (let i = 0; i < 3; i++) this.add('stall', tileX(49 + i * 2), tileX(26), 0, 'bathroom', true);
    for (let i = 0; i < 3; i++) this.add('sink', tileX(54) + 0.6, tileX(29 + i), -Math.PI / 2, 'bathroom');
    // lounge
    this.add('sofa', tileX(59), tileX(33) + 0.3, Math.PI, 'lounge', true);
    this.add('coffee', tileX(62) + 0.5, tileX(26), -Math.PI / 2, 'lounge', true);
    this.add('table', tileX(58) + 1, tileX(28), 0, 'lounge', true);
    this.add('fridge', tileX(56) - 0.5, tileX(26), Math.PI / 2, 'lounge', true);
    // auditorium
    this.add('stage', tileX(55) + 1, tileX(36), 0, 'auditorium');
    for (let row = 0; row < 3; row++) this.add('seats', tileX(55) + 1, tileX(41 + row * 2), 0, 'auditorium', false, { w: 18 });
    this.seats.auditorium = [];
    for (let i = 0; i < 10; i++) this.seats.auditorium.push({ x: tileX(50) + i * 1.8, z: tileX(41) + 0.4 });
  }

  private makeLockers() {
    let i = 0;
    const near = (x: number, y: number) => this.doors.has(y * W + x) || this.doors.has(y * W + x - 1) || this.doors.has(y * W + x + 1)
      || this.doors.has((y - 1) * W + x) || this.doors.has((y + 1) * W + x);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      if (this.roomAt[y * W + x] !== 'hall' || this.doors.has(y * W + x) || this.block[y * W + x]) continue;
      const sides: [number, number, number][] = [[0, -1, 0], [0, 1, Math.PI], [-1, 0, Math.PI / 2], [1, 0, -Math.PI / 2]];
      for (const [dx, dy, rot] of sides) {
        const nx = x + dx, ny = y + dy;
        if (!this.isWall(nx, ny) || near(nx, ny)) continue;
        if (nx === CRACK.x && ny === CRACK.y) continue;
        if (this.props.some((p) => toTile(p.x) === x && toTile(p.z) === y && p.kind !== 'clock' && p.kind !== 'poster')) continue;
        // two lockers per tile, against the wall
        for (const off of [-0.5, 0.5]) {
          const lx = tileX(x) + dx * 0.72 + (dy !== 0 ? off : 0);
          const lz = tileX(y) + dy * 0.72 + (dx !== 0 ? off : 0);
          this.lockers.push({ x: lx, z: lz, rot, tx: x, ty: y, i: i++ });
        }
      }
    }
  }
}

/** Grid path from tile a to tile b (BFS, 8 neighbours without corner cutting). Returns tile indexes, a excluded. */
export function findPath(s: School, ax: number, ay: number, bx: number, by: number, ignoreBlocks = false): number[] | null {
  if (s.isWall(bx, by)) return null;
  const start = ay * W + ax, goal = by * W + bx;
  if (start === goal) return [];
  const prev = new Int32Array(W * H).fill(-1);
  prev[start] = start;
  const q = new Int32Array(W * H);
  let h = 0, t = 0;
  q[t++] = start;
  const free = (x: number, y: number) => (ignoreBlocks ? !s.isWall(x, y) : !s.isBlocked(x, y)) || y * W + x === goal;
  while (h < t) {
    const c = q[h++];
    if (c === goal) break;
    const cx = c % W, cy = (c / W) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const n = ny * W + nx;
      if (prev[n] !== -1 || !free(nx, ny)) continue;
      if (dx && dy && (!free(cx + dx, cy) || !free(cx, cy + dy))) continue;
      prev[n] = c;
      q[t++] = n;
    }
  }
  if (prev[goal] === -1) return null;
  const out: number[] = [];
  for (let c = goal; c !== start; c = prev[c]) out.push(c);
  return out.reverse();
}

/** True when nothing solid is between two points (walls only), walking the grid. */
export function lineOfSight(s: School, x0: number, z0: number, x1: number, z1: number): boolean {
  const dist = Math.hypot(x1 - x0, z1 - z0);
  const steps = Math.ceil(dist / 0.5);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (s.isWall(toTile(x0 + (x1 - x0) * t), toTile(z0 + (z1 - z0) * t))) return false;
  }
  return true;
}

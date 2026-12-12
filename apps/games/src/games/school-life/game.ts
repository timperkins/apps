// School Life rules: time, meters, people, classes, skipping and teachers searching, detention, bullies,
// lockers, food, exercise, field day, the pickaxe room and Apocalypse zombies. No DOM here: the UI reads
// `events` and calls the methods at the bottom.
import {
  BULLIES, CAFETERIA, DAYS_PER_YEAR, DAY_END, DAY_START, FIELD_DAY_DAY, GAME_MIN_PER_SEC, LAST_GRADE, PERIODS, SCHEDULE, STAFF, STORE,
  STUDENTS, SUBJECT_NAME, SUBJECT_ROOM, TEACHERS, VENDING, CHAT_LINES, JOKES, LOCKER_JUNK, isLateCollege, gradeName,
  type Extra, type Food, type Look, type Personality, type Subject,
} from './data';
import { CRACK, ROOMS, SECRET, School, TILE, W, findPath, lineOfSight, tileX, toTile, type Locker, type Prop } from './world';

export type Kind = 'student' | 'bully' | 'teacher' | 'staff' | 'zombie';
export interface Person {
  id: string; name: string; kind: Kind; g: 'b' | 'g'; p: Personality; look: Look;
  x: number; z: number; dir: number; moving: boolean; walk: number; running: boolean;
  path: number[]; goal: { x: number; z: number } | null; state: string; t: number; wait: number;
  friend: number; love: number; isFriend: boolean; talkedAt: number;
  punchCd: number; hp: number; hit: number; swing: number;
  room?: string; subject?: Subject; extra?: Extra; str: number; ath: number;
  bubble: string; bubbleT: number; seat?: { x: number; z: number };
  out?: boolean; team?: number; ball?: number; throwT?: number; lane?: number; raceX?: number;
  home: { x: number; z: number };
}
export interface Player {
  x: number; z: number; dir: number; pitch: number; walk: number; moving: boolean; running: boolean;
  hp: number; hunger: number; mood: number; sp: number; pop: number; str: number; spd: number; tired: number;
  money: number; aid: number; snacks: number; ring: boolean; pickaxe: boolean;
  hiding: number; sitting: Prop | null; swing: number; hitT: number; clothes: number; washT: number;
}
export interface Ball { x: number; y: number; z: number; vx: number; vy: number; vz: number; owner: string | null; live: boolean; team: number; by: string }
export interface Fx { x: number; y: number; z: number; t: number; kind: 'poof' | 'hit' | 'heart' | 'dust' | 'star' }
export interface ReportLine { attended: number; skipped: number; right: number; total: number }
export type Report = Record<Subject, ReportLine>;

export type ChoiceId = 'steal_snacks' | 'copy_homework' | 'sit_lunch' | 'lost_money' | 'alone' | 'food_fight' | 'prank' | 'dare' | 'note' | 'study' | 'lunch_money';
export interface ChoiceOpt { label: string; hint: string }
export type GameEvent =
  | { t: 'toast'; text: string; icon?: string }
  | { t: 'sfx'; name: string }
  | { t: 'classPrompt'; subject: Subject }
  | { t: 'fieldDayPrompt' }
  | { t: 'caught'; who: string; canRun: boolean }
  | { t: 'choice'; id: ChoiceId; who: string; text: string; opts: ChoiceOpt[] }
  | { t: 'talk'; who: string }
  | { t: 'shop'; kind: 'vending' | 'cafeteria' | 'store' }
  | { t: 'cutscene'; id: string; who?: string }
  | { t: 'dodgeEnd'; won: boolean; outs: number }
  | { t: 'raceEnd'; place: number }
  | { t: 'extraPrompt'; extra: Extra; who: string }
  | { t: 'goal' }
  | { t: 'faint' };

export interface SaveData {
  v: 1; name: string; color: string; gender: 'b' | 'g'; skin: number; hair: number; hairStyle: number; mode: 'normal' | 'apocalypse';
  grade: number; day: number; minutes: number; handled: number[];
  player: Omit<Player, 'x' | 'z' | 'dir' | 'pitch' | 'walk' | 'moving' | 'running' | 'hiding' | 'sitting' | 'swing' | 'hitT'>;
  rel: Record<string, { f: number; l: number; fr: boolean }>; teacherLike: Record<string, number>;
  goals: number[]; visited: string[]; rulesSeen: boolean; partner: string | null; spouse: string | null; dug: boolean;
  dentist: number; faintedThisYear: boolean; report: Report; lockersOpened: number[];
  stats: { classes: number; skipped: number; detentions: number; zombies: number; fieldDays: number; years: number; fights: number };
}

const SKINS = ['#f6d2b3', '#e8b48f', '#c98d62', '#9c6542', '#6e4529', '#f1c7a0'];
const HAIRS = ['#3b2414', '#6b3f1d', '#c88a3a', '#1c1c22', '#e6c25a', '#a4381f', '#5a3a2a'];
export { SKINS, HAIRS };

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(a: T[]): T => a[Math.floor(Math.random() * a.length)];
const clamp = (v: number, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const angDiff = (a: number, b: number) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
const R_PLAYER = 0.32;
const EXPLORE_ROOMS = ['library', 'reading', 'math', 'spelling', 'gym', 'cafeteria', 'nurse', 'office', 'art', 'music', 'store', 'science', 'bathroom', 'lobby', 'auditorium', 'lounge'];
export const EXPLORE_NEED = 10;

const emptyReport = (): Report => ({
  reading: { attended: 0, skipped: 0, right: 0, total: 0 }, math: { attended: 0, skipped: 0, right: 0, total: 0 },
  pe: { attended: 0, skipped: 0, right: 0, total: 0 }, spelling: { attended: 0, skipped: 0, right: 0, total: 0 },
});

export class Game {
  school: School;
  name: string; color: string; gender: 'b' | 'g'; skin: number; hair: number; hairStyle: number;
  skins = SKINS; hairs = HAIRS;
  mode: 'normal' | 'apocalypse';
  grade = 0; day = 0; minutes = DAY_START;
  /** Periods of today already started (index into PERIODS). */
  handled = new Set<number>();
  me: Player;
  people: Person[] = [];
  zombies: Person[] = [];
  balls: Ball[] = [];
  fx: Fx[] = [];
  events: GameEvent[] = [];
  /** The UI sets this while a popup, class, menu or cutscene is open. */
  paused = false;
  teacherLike: Record<string, number> = {};
  goals = new Set<number>();
  visited = new Set<string>();
  rulesSeen = false;
  partner: string | null = null;
  spouse: string | null = null;
  dentist = 0;
  faintedThisYear = false;
  report: Report = emptyReport();
  lockersOpened = new Set<number>();
  lockerLoot: number[] = []; // 0 junk, 1 money, 2 first aid
  stats = { classes: 0, skipped: 0, detentions: 0, zombies: 0, fieldDays: 0, years: 0, fights: 0 };
  /** The teacher looking for you while you skip, and whether they've seen you. */
  search: { who: string; until: number; chasing: boolean; chaseT: number; ranOnce: boolean } | null = null;
  /** Which class is going on now (attended), for the classroom picture. */
  inClass: Subject | null = null;
  sub: 'none' | 'dodgeball' | 'race' = 'none';
  subT = 0;
  raceLen = 20;
  nextChoice = 0;
  zombieT = 0;
  lastSeenPeriod = -1;
  get time() { return this.minutes; }

  constructor(s: { name: string; color: string; gender: 'b' | 'g'; skin: number; hair: number; hairStyle: number; mode: 'normal' | 'apocalypse' }, save?: SaveData) {
    this.name = s.name; this.color = s.color; this.gender = s.gender; this.skin = s.skin; this.hair = s.hair; this.hairStyle = s.hairStyle; this.mode = s.mode;
    this.school = new School(!!save?.dug);
    const lobby = ROOMS.find((r) => r.id === 'lobby')!;
    this.me = {
      x: tileX(12), z: tileX(lobby.y1 - 1), dir: Math.PI, pitch: 0, walk: 0, moving: false, running: false,
      hp: 100, hunger: 80, mood: 70, sp: 50, pop: 20, str: 10, spd: 10, tired: 0, money: 10, aid: 0, snacks: 0, ring: false, pickaxe: false,
      hiding: -1, sitting: null, swing: 0, hitT: 0, clothes: 0, washT: 0,
    };
    for (const t of TEACHERS) this.teacherLike[t.id] = 50;
    this.makePeople();
    if (save) this.load(save);
    this.rollLockers();
    this.placeForTime(true);
    this.nextChoice = this.minutes + rnd(40, 80);
  }

  // ---------- people ----------
  private makePeople() {
    const mk = (d: { id: string; name: string; g: 'b' | 'g'; look: Look }, kind: Kind, p: Personality, extra: Partial<Person> = {}): Person => ({
      id: d.id, name: d.name, kind, g: d.g, p, look: d.look, x: 0, z: 0, dir: 0, moving: false, walk: 0, running: false,
      path: [], goal: null, state: 'idle', t: 0, wait: rnd(0, 3), friend: 0, love: 0, isFriend: false, talkedAt: -999,
      punchCd: rnd(20, 60), hp: 3, hit: 0, swing: 0, str: rnd(10, 30), ath: rnd(15, 55), bubble: '', bubbleT: 0, home: { x: 0, z: 0 }, ...extra,
    });
    for (const s of STUDENTS) this.people.push(mk(s, 'student', s.p, { friend: rnd(-5, 12) }));
    for (const b of BULLIES) this.people.push(mk(b, 'bully', b.p, { friend: rnd(-30, -15), str: rnd(28, 45), ath: rnd(35, 60) }));
    for (const t of TEACHERS) this.people.push(mk(t, 'teacher', 'nice', { room: t.room, subject: t.subject, extra: t.extra, friend: 0 }));
    for (const s of STAFF) this.people.push(mk(s, 'staff', 'nice', { room: s.room }));
    // where staff and teachers stand
    for (const p of this.people) {
      if (p.kind === 'teacher' || p.kind === 'staff') {
        const desk = this.school.props.find((q) => q.room === p.room && (q.kind === 'tdesk' || q.kind === 'counter' || q.kind === 'storecounter'));
        if (p.id === 'dumpling') p.home = { x: tileX(28) + 1, z: tileX(46) + 0.55 };
        else if (p.id === 'clerk') p.home = { x: tileX(35) + 1, z: tileX(26) - 0.1 };
        else if (desk) p.home = { x: desk.x, z: desk.z - 1.2 };
        else { const r = ROOMS.find((q) => q.id === p.room)!; p.home = { x: tileX(r.x0 + 1), z: tileX(r.y0 + 1) }; }
        if (p.id === 'bruno') p.home = { x: tileX(55) + 1, z: tileX(10) };
        if (p.id === 'higgins') p.home = { x: tileX(4), z: tileX(29) + 0.4 };
        if (p.id === 'nurse') p.home = { x: tileX(11), z: tileX(28) };
      }
    }
  }
  person(id: string) { return this.people.find((p) => p.id === id) ?? this.zombies.find((p) => p.id === id); }
  get friends() { return this.people.filter((p) => p.isFriend); }
  get enemies() { return this.people.filter((p) => (p.kind === 'student' || p.kind === 'bully') && p.friend < -20); }
  /** Who could be your girlfriend / boyfriend. */
  crushable(p: Person) { return p.kind === 'student' && p.g !== this.gender && this.grade >= 6; }
  partnerWord(): 'girlfriend' | 'boyfriend' { return this.gender === 'b' ? 'girlfriend' : 'boyfriend'; }
  /** How clean your clothes are, 0 (raggy, torn, muddy) to 1. Tim's page: "through the years you get more cleaned up". */
  get clean() { return clamp(this.grade / 13 + this.me.clothes * 0.12 + (this.me.washT > 0 ? 0.12 : 0), 0, 1); }
  get scale() { return 0.62 + 0.38 * Math.min(1, this.grade / 12); }

  period(): { p: (typeof PERIODS)[number]; i: number } | null {
    for (let i = 0; i < PERIODS.length; i++) if (this.minutes >= PERIODS[i].start && this.minutes < PERIODS[i].end) return { p: PERIODS[i], i };
    return null;
  }
  subjectFor(slot: number): Subject | null { return SCHEDULE[this.day]?.[slot] ?? null; }
  isFieldDayTime() { return this.day === FIELD_DAY_DAY && this.minutes >= 750; }
  periodLabel(): string {
    const pr = this.period();
    if (!pr) return 'School is out';
    if (pr.p.kind === 'class') {
      if (this.day === FIELD_DAY_DAY && pr.p.slot! >= 2) return '🏆 Field Day';
      const s = this.subjectFor(pr.p.slot!);
      return s ? `${SUBJECT_NAME[s]} class` : pr.p.label;
    }
    return pr.p.label;
  }

  // ---------- saving ----------
  save(): SaveData {
    const { x: _x, z: _z, dir: _d, pitch: _p, walk: _w, moving: _m, running: _r, hiding: _h, sitting: _s, swing: _sw, hitT: _ht, ...player } = this.me;
    const rel: SaveData['rel'] = {};
    for (const p of this.people) if (p.kind === 'student' || p.kind === 'bully') rel[p.id] = { f: Math.round(p.friend), l: Math.round(p.love), fr: p.isFriend };
    return {
      v: 1, name: this.name, color: this.color, gender: this.gender, skin: this.skin, hair: this.hair, hairStyle: this.hairStyle, mode: this.mode,
      grade: this.grade, day: this.day, minutes: this.minutes, handled: [...this.handled], player, rel, teacherLike: { ...this.teacherLike },
      goals: [...this.goals], visited: [...this.visited], rulesSeen: this.rulesSeen, partner: this.partner, spouse: this.spouse, dug: this.school.dug,
      dentist: this.dentist, faintedThisYear: this.faintedThisYear, report: this.report, lockersOpened: [...this.lockersOpened], stats: { ...this.stats },
    };
  }
  private load(s: SaveData) {
    this.grade = s.grade; this.day = s.day; this.minutes = s.minutes; this.handled = new Set(s.handled);
    Object.assign(this.me, s.player);
    for (const p of this.people) { const r = s.rel[p.id]; if (r) { p.friend = r.f; p.love = r.l; p.isFriend = r.fr; } }
    Object.assign(this.teacherLike, s.teacherLike);
    this.goals = new Set(s.goals); this.visited = new Set(s.visited); this.rulesSeen = s.rulesSeen;
    this.partner = s.partner; this.spouse = s.spouse; this.dentist = s.dentist; this.faintedThisYear = s.faintedThisYear;
    this.report = s.report ?? emptyReport(); this.lockersOpened = new Set(s.lockersOpened); Object.assign(this.stats, s.stats);
    // a game saved in the middle of a period carries on from its start, with the popup again
    const pr = this.period();
    if (pr && pr.p.kind !== 'free') { this.minutes = pr.p.start; this.handled.delete(pr.i); }
  }

  private rollLockers() {
    this.lockerLoot = this.school.lockers.map(() => { const r = Math.random(); return r < 0.1 ? 2 : r < 0.36 ? 1 : 0; });
  }

  // ---------- helpers ----------
  emit(e: GameEvent) { this.events.push(e); }
  toast(text: string, icon?: string) { this.emit({ t: 'toast', text, icon }); }
  say(p: Person, text: string, t = 2.6) { p.bubble = text; p.bubbleT = t; }
  addFriend(p: Person, d: number) {
    p.friend = clamp(p.friend + d, -100, 100);
    if (p.isFriend && p.friend < 25) { p.isFriend = false; this.toast(`${p.name} isn't your friend any more.`, '💔'); }
  }
  addMood(d: number) { this.me.mood = clamp(this.me.mood + d); }
  addPop(d: number) { this.me.pop = clamp(this.me.pop + d); }
  hurt(d: number) {
    if (this.me.hp <= 0) return;
    this.me.hp = clamp(this.me.hp - d);
    this.me.hitT = 0.4;
    if (this.me.hp <= 0) this.faint();
  }
  private faint() {
    this.faintedThisYear = true;
    this.emit({ t: 'faint' });
  }
  /** After fainting: wake up in the nurse's office an hour later. */
  wakeAtNurse() {
    this.me.hp = 60; this.addMood(-10); this.addPop(-3);
    const lost = Math.floor(this.me.money * 0.2);
    this.me.money -= lost;
    this.teleport(tileX(13), tileX(30), Math.PI);
    this.advance(60);
    this.toast(`You woke up at the nurse's office.${lost ? ` You lost $${lost}.` : ''}`, '🏥');
  }
  teleport(x: number, z: number, dir = this.me.dir) {
    this.me.x = x; this.me.z = z; this.me.dir = dir; this.me.hiding = -1; this.me.sitting = null;
  }
  /** Moves the clock forward (used by detention, fainting and classes). Meters change as if the time passed. */
  advance(min: number) {
    const end = Math.min(DAY_END, this.minutes + min);
    const step = end - this.minutes;
    if (step > 0) this.meters(step);
    this.minutes = end;
    // periods passed over without happening count as handled
    for (let i = 0; i < PERIODS.length; i++) if (PERIODS[i].end <= this.minutes) this.handled.add(i);
  }
  /** Meters over `gm` game minutes. Tim's pages: low food lowers mood and health; low mood lowers S.P.; no rest lowers mood. */
  private meters(gm: number) {
    const m = this.me, h = gm / 60;
    m.hunger = clamp(m.hunger - 9 * h);
    if (m.hunger < 20) { this.addMood(-4 * h); m.hp = clamp(m.hp - 1.5 * h); if (m.hp <= 0) this.faint(); }
    const resting = !!m.sitting || this.school.roomOf(m.x, m.z) === 'secret';
    if (resting) { m.tired = clamp(m.tired - 35 * h); this.addMood(6 * h); }
    else m.tired = clamp(m.tired + 3 * h);
    if (m.tired > 60) this.addMood(-(m.tired > 85 ? 7 : 3) * h);
    if (m.mood < 30) m.sp = clamp(m.sp - 2 * h);
    if (m.washT > 0) m.washT = Math.max(0, m.washT - gm);
    // popularity slowly drifts toward how many friends you have and how you look
    const target = clamp(12 + this.friends.length * 7 + this.clean * 18 - this.enemies.length * 3 + (this.partner ? 8 : 0) + (this.spouse ? 8 : 0));
    m.pop += (target - m.pop) * Math.min(1, 0.04 * h);
  }

  // ---------- the main update ----------
  update(dt: number, input: { mx: number; mz: number; run: boolean }) {
    if (this.paused) { this.animOnly(dt); return; }
    if (this.sub === 'dodgeball') { this.updateDodge(dt, input); this.animOnly(dt, true); return; }
    if (this.sub === 'race') { this.updateRace(dt); this.animOnly(dt, true); return; }
    const gm = dt * GAME_MIN_PER_SEC;
    this.minutes += gm;
    this.meters(gm);
    this.movePlayer(dt, input);
    this.checkRoom();
    this.checkPeriods();
    if (this.paused) return;
    this.updatePeople(dt);
    if (this.mode === 'apocalypse') this.updateZombies(dt);
    this.updateSearch(dt);
    this.maybeChoice();
    this.animOnly(dt, true);
    if (this.minutes >= DAY_END) this.emit({ t: 'cutscene', id: 'dayEnd' }), (this.paused = true);
  }
  private animOnly(dt: number, simRunning = false) {
    for (const p of [...this.people, ...this.zombies]) {
      if (p.bubbleT > 0) p.bubbleT -= dt;
      if (p.hit > 0) p.hit -= dt;
      if (p.swing > 0) p.swing -= dt;
      if (p.moving) p.walk += dt * (p.running ? 13 : 8);
    }
    if (this.me.swing > 0) this.me.swing -= dt;
    if (this.me.hitT > 0) this.me.hitT -= dt;
    if (this.me.moving) this.me.walk += dt * (this.me.running ? 13 : 8.5);
    for (const f of this.fx) f.t += dt;
    this.fx = this.fx.filter((f) => f.t < 1);
    if (!simRunning) for (const p of this.people) p.moving = false;
  }

  speed() { return (this.me.running ? 5.6 + this.me.spd * 0.04 : 3.6 + this.me.spd * 0.02) * (0.85 + 0.15 * this.scale); }
  private movePlayer(dt: number, input: { mx: number; mz: number; run: boolean }) {
    const m = this.me;
    m.moving = false;
    if (m.hiding >= 0) return;
    const len = Math.hypot(input.mx, input.mz);
    if (len < 0.05) { m.running = false; return; }
    if (m.sitting) m.sitting = null;
    m.running = input.run;
    const sp = this.speed() * Math.min(1, len);
    const dx = (input.mx / len) * sp * dt, dz = (input.mz / len) * sp * dt;
    this.slide(m, dx, dz, R_PLAYER);
    m.moving = true;
  }
  /** Moves a thing, sliding along walls and furniture. */
  slide(o: { x: number; z: number }, dx: number, dz: number, r: number, ignoreBlocks = false) {
    const free = (x: number, z: number) => {
      for (const [ox, oz] of [[-r, -r], [r, -r], [-r, r], [r, r]]) {
        const tx = toTile(x + ox), ty = toTile(z + oz);
        if (ignoreBlocks ? this.school.isWall(tx, ty) : this.school.isBlocked(tx, ty)) return false;
      }
      return true;
    };
    if (free(o.x + dx, o.z)) o.x += dx;
    if (free(o.x, o.z + dz)) o.z += dz;
  }
  private checkRoom() {
    const r = this.school.roomOf(this.me.x, this.me.z);
    if (r && EXPLORE_ROOMS.includes(r) && !this.visited.has(r)) {
      this.visited.add(r);
      const name = ROOMS.find((q) => q.id === r)!.name;
      if (this.grade === 0) this.toast(`Explored: ${name} (${Math.min(this.visited.size, EXPLORE_NEED)}/${EXPLORE_NEED})`, '🧭');
      this.checkGoal();
    }
  }

  // ---------- the bell ----------
  private checkPeriods() {
    const pr = this.period();
    if (!pr || this.handled.has(pr.i)) return;
    this.handled.add(pr.i);
    const { p } = pr;
    if (p.kind === 'class') {
      if (this.day === FIELD_DAY_DAY && p.slot! >= 2) {
        if (p.slot === 2) { this.emit({ t: 'sfx', name: 'bell' }); this.emit({ t: 'fieldDayPrompt' }); this.paused = true; }
        return;
      }
      const s = this.subjectFor(p.slot!);
      if (!s) return;
      this.emit({ t: 'sfx', name: 'bell' });
      this.emit({ t: 'classPrompt', subject: s });
      this.paused = true;
    } else if (p.kind === 'lunch') {
      this.emit({ t: 'sfx', name: 'bell' });
      this.toast('Lunch time! The cafeteria is open.', '🍕');
    } else if (p.label === 'Recess') {
      this.emit({ t: 'sfx', name: 'bell' });
      this.toast('Recess! Go anywhere in the school.', '🎈');
    }
    this.placeForTime(false);
  }

  /** Sends everyone where they belong for this part of the day. `snap` puts them there right away. */
  placeForTime(snap: boolean) {
    const pr = this.period();
    const kind = pr?.p.kind ?? 'free';
    const subj = pr && pr.p.kind === 'class' ? this.subjectFor(pr.p.slot!) : null;
    const field = this.isFieldDayTime();
    const students = this.people.filter((p) => p.kind === 'student' || p.kind === 'bully');
    students.forEach((p, i) => {
      if (p.state === 'room') return;
      let spot: { x: number; z: number } | null = null;
      if (field) spot = { x: tileX(50) + (i % 7) * 3.5, z: tileX(4) + Math.floor(i / 7) * 3 };
      else if (kind === 'class' && subj) {
        const seats = this.school.seats[SUBJECT_ROOM[subj]];
        if (seats) spot = seats[(i + 1) % seats.length];
        else spot = { x: tileX(50) + (i % 6) * 4, z: tileX(4) + Math.floor(i / 6) * 4 };
      } else if (kind === 'lunch') {
        const tables = this.school.props.filter((q) => q.kind === 'table' && q.room === 'cafeteria');
        const tb = tables[i % tables.length];
        spot = { x: tb.x + (i % 2 ? 1.6 : -1.6), z: tb.z + (Math.floor(i / tables.length) % 2 ? 1.1 : -1.1) };
      }
      p.seat = spot ?? undefined;
      p.state = spot ? 'go' : 'wander';
      p.path = []; p.goal = null; p.wait = rnd(0, 2);
      if (snap) {
        const at = spot ?? this.randomHall();
        p.x = at.x + rnd(-0.2, 0.2); p.z = at.z + rnd(-0.2, 0.2);
      }
    });
    for (const p of this.people) if (p.kind === 'teacher' || p.kind === 'staff') {
      if (this.search?.who === p.id) continue;
      p.state = 'home'; p.path = []; p.goal = null;
      if (snap || Math.hypot(p.x - p.home.x, p.z - p.home.z) > 40) { p.x = p.home.x; p.z = p.home.z; p.dir = 0; }
    }
  }
  randomHall() {
    const i = pick(this.school.wander);
    return { x: tileX(i % W) + rnd(-0.6, 0.6), z: tileX((i / W) | 0) + rnd(-0.6, 0.6) };
  }

  // ---------- class ----------
  /** Attend: the UI then runs the class mini game and calls finishClass. */
  attend(s: Subject) {
    const room = SUBJECT_ROOM[s];
    this.inClass = s;
    if (s === 'pe') { this.startDodgeball(); return; }
    const seat = this.school.seats[room][0];
    this.teleport(seat.x, seat.z, Math.PI);
    this.placeForTime(true);
  }
  /** Tim's page: going to classes gives S.P. */
  finishClass(s: Subject, right: number, total: number, hated: boolean) {
    const pr = this.period();
    const r = this.report[s];
    r.attended++; r.right += right; r.total += total;
    this.stats.classes++;
    const m = this.me;
    m.sp = clamp(m.sp + 1 + right * 1.6 - (total - right) * 0.4);
    m.tired = clamp(m.tired + (s === 'pe' ? 16 : 11));
    this.addMood(s === 'pe' ? -2 : -3);
    if (s === 'pe') { m.str = clamp(m.str + 2); m.spd = clamp(m.spd + 2.5); }
    const t = TEACHERS.find((q) => q.subject === s)!;
    this.teacherLike[t.id] = clamp(this.teacherLike[t.id] + right * 1.5);
    this.inClass = null;
    this.sub = 'none';
    if (pr && pr.p.kind === 'class') this.minutes = pr.p.end;
    if (hated) { this.toast('"I hate class" got you sent to detention!', '😠'); this.detention(); return; }
    // walk out into the hall by the classroom door
    const room = ROOMS.find((q) => q.id === SUBJECT_ROOM[s])!;
    const doorX = room.id === 'gym' ? tileX(54) + 1 : tileX(Math.round((room.x0 + room.x1) / 2));
    this.teleport(doorX, tileX(22), 0);
    this.placeForTime(true);
    this.checkPeriods();
  }
  /** Tim's page: if you skip, a teacher looks for you with a range of their sight. */
  skip(s: Subject) {
    this.report[s].skipped++;
    this.stats.skipped++;
    this.me.sp = clamp(this.me.sp - 4);
    this.addMood(3);
    const t = this.people.find((p) => p.subject === s && p.kind === 'teacher')!;
    const pr = this.period()!;
    this.search = { who: t.id, until: pr.p.end, chasing: false, chaseT: 0, ranOnce: false };
    t.state = 'search'; t.path = []; t.goal = null; t.wait = 1.5;
    this.say(t, `Where is ${this.name}?!`, 3);
    this.placeForTime(false);
    this.toast(`${t.name} is looking for you! Stay out of their sight (the yellow cone).`, '🔦');
  }
  /** Extra classes (Tim's page: "you can do extra classes"). */
  finishExtra(extra: Extra, right: number, total: number) {
    const m = this.me;
    m.sp = clamp(m.sp + right * 1.4);
    m.tired = clamp(m.tired + 12);
    this.addMood(-4); // too many classes
    this.advance(30);
    const t = TEACHERS.find((q) => q.extra === extra)!;
    this.teacherLike[t.id] = clamp(this.teacherLike[t.id] + 4 + right);
    this.addPop(1);
    this.toast(`Extra ${extra} class: ${right}/${total} right. +S.P.`, '⭐');
  }

  private updateSearch(dt: number) {
    const s = this.search;
    if (!s) return;
    const t = this.person(s.who)!;
    if (this.minutes >= s.until) {
      this.search = null; t.state = 'home'; t.path = []; t.goal = null; t.running = false;
      this.toast(`${t.name} gave up looking for you.`, '😮‍💨');
      return;
    }
    const m = this.me;
    const safe = m.hiding >= 0 || this.school.roomOf(m.x, m.z) === 'secret';
    const d = Math.hypot(m.x - t.x, m.z - t.z);
    if (s.chasing) {
      s.chaseT -= dt;
      if (safe || s.chaseT <= 0) {
        s.chasing = false; t.state = 'search'; t.running = false; t.path = []; t.goal = null;
        this.say(t, safe ? 'Huh? Where did they go?' : '*huff* *puff* ...so fast...', 2.5);
        return;
      }
      if (d < 1.1) {
        t.running = false; t.moving = false;
        this.emit({ t: 'caught', who: t.id, canRun: !s.ranOnce });
        this.paused = true;
      }
      return;
    }
    if (!safe && this.inCone(t, m.x, m.z)) {
      s.chasing = true; s.chaseT = 9; t.state = 'chase'; t.running = true;
      this.say(t, `${this.name}! Stop right there!`, 2.5);
      this.emit({ t: 'sfx', name: 'whistle' });
    }
  }
  /** The teacher's sight: 13 m, 70° wide, blocked by walls. */
  inCone(t: Person, x: number, z: number) {
    const d = Math.hypot(x - t.x, z - t.z);
    if (d > 13) return false;
    if (d < 1.5) return true;
    const a = Math.atan2(x - t.x, z - t.z);
    if (Math.abs(angDiff(t.dir, a)) > 0.62) return false;
    return lineOfSight(this.school, t.x, t.z, x, z);
  }
  /** Tim's page: "Sorry" = -12 health and 35% detention. "I had a dentist appointment" works, but used too much = -60 health and 95%. */
  excuse(kind: 'sorry' | 'dentist' | 'run') {
    const s = this.search!;
    const t = this.person(s.who)!;
    this.paused = false;
    if (kind === 'run') {
      s.ranOnce = true; s.chaseT = 7; t.wait = 1.2;
      this.say(t, 'Hey! Come back here!', 2);
      return;
    }
    let det: number;
    if (kind === 'sorry') { this.hurt(12); det = 0.35; this.say(t, 'Sorry isn\'t good enough... maybe.', 2.5); }
    else {
      this.dentist++;
      if (this.dentist > 2) { this.hurt(60); det = 0.95; this.say(t, 'ANOTHER dentist appointment?!', 3); }
      else { det = 0.1; this.say(t, 'Oh. Okay. Get a note next time.', 2.5); }
    }
    det += (50 - this.teacherLike[t.id]) / 400;
    this.search = null;
    t.state = 'home'; t.running = false; t.path = []; t.goal = null;
    if (this.me.hp <= 0) return;
    if (Math.random() < det) this.detention();
    else this.toast('Phew! No detention.', '😅');
  }
  /** Tim's page: detention makes all teachers like you less and friends like you a little less. */
  detention() {
    this.stats.detentions++;
    for (const k of Object.keys(this.teacherLike)) this.teacherLike[k] = clamp(this.teacherLike[k] - 8);
    for (const p of this.people) if (p.isFriend || p.friend > 20) this.addFriend(p, -4);
    this.addMood(-10);
    this.search = null;
    for (const p of this.people) if (p.kind === 'teacher') { p.state = 'home'; p.running = false; }
    this.teleport(tileX(4) + 1, tileX(41) + 0.7, Math.PI);
    this.emit({ t: 'cutscene', id: 'detention' });
    this.paused = true;
  }
  /** After the detention scene: an hour sitting there, then back in the hall. */
  afterDetention() {
    const pr = this.period();
    this.advance(pr && pr.p.kind === 'class' ? Math.max(30, pr.p.end - this.minutes) : 60);
    this.teleport(tileX(18), tileX(40), 0);
    this.placeForTime(true);
    this.paused = false;
  }

  // ---------- people moving ----------
  private updatePeople(dt: number) {
    const m = this.me;
    const zs = this.zombies;
    for (const p of this.people) {
      p.moving = false;
      if (p.kind === 'staff') { this.face(p, m.x, m.z, dt, 6); continue; }
      if (p.wait > 0) { p.wait -= dt; if (p.state !== 'chase') { this.faceMeIfClose(p, dt); continue; } }
      // run from zombies
      if (zs.length && p.kind !== 'teacher') {
        const z = zs.find((q) => Math.hypot(q.x - p.x, q.z - p.z) < 7);
        if (z) { const a = Math.atan2(p.x - z.x, p.z - z.z); p.running = true; this.walkDir(p, a, 5, dt); if (Math.random() < 0.004) this.say(p, pick(['AAAH!', 'Zombie!!', 'Help!']), 1.5); continue; }
      }
      p.running = false;
      switch (p.state) {
        case 'home':
          if (this.walkTo(p, p.home.x, p.home.z, dt, 3)) this.faceMeIfClose(p, dt);
          break;
        case 'search': {
          const s = this.search;
          if (!p.goal || this.walkTo(p, p.goal.x, p.goal.z, dt, 3.3)) {
            // look around, then pick somewhere new, often near where you are
            if (!p.goal) { p.goal = Math.random() < 0.45 ? { x: m.x + rnd(-12, 12), z: m.z + rnd(-12, 12) } : this.randomHall(); p.path = []; }
            else { p.goal = null; p.wait = rnd(0.8, 1.8); p.dir += rnd(-1.5, 1.5); }
            if (p.goal && this.school.isWall(toTile(p.goal.x), toTile(p.goal.z))) p.goal = null;
          }
          if (s && !s.chasing) p.dir += Math.sin(performance.now() / 600) * dt * 0.8;
          break;
        }
        case 'chase':
          p.running = true;
          this.chaseMe(p, 6.1, dt);
          break;
        case 'go':
          if (p.seat && this.walkTo(p, p.seat.x, p.seat.z, dt, 3.4)) { p.state = 'seated'; p.dir = Math.PI; }
          break;
        case 'seated':
          if (this.period()?.p.kind === 'class') p.dir += ((p.seat && this.school.roomOf(p.x, p.z) !== 'gym' ? Math.PI : p.dir) - p.dir) * Math.min(1, dt * 5);
          else this.faceMeIfClose(p, dt);
          if (Math.random() < dt * 0.02) this.say(p, pick(['...', '*yawn*', 'Hmm.', '🎶']), 1.5);
          break;
        case 'approach': {
          if (this.walkTo(p, m.x, m.z, dt, 3.6, 1.6)) { p.state = 'talking'; this.startChoice(p); }
          break;
        }
        case 'talking': this.face(p, m.x, m.z, dt, 6); break;
        case 'room': {
          const tx = tileX(39) + rnd(-0.1, 0.1) + (p.id.length % 3) * 0.9, tz = tileX(40) + (p.id.length % 2) * 1.2;
          if (this.walkTo(p, tx, tz, dt, 3.8)) { this.faceMeIfClose(p, dt); if (this.school.roomOf(m.x, m.z) === 'secret') { this.addFriend(p, dt * 0.15); if (Math.random() < dt * 0.05) this.say(p, pick(['Best room ever!', 'So cozy.', 'Can I live here?', '😎']), 2); } }
          break;
        }
        case 'bully':
          p.running = true;
          if (this.chaseMe(p, 4.6, dt) && p.punchCd <= 0) this.bullyPunch(p);
          if (m.hiding >= 0 || this.school.roomOf(m.x, m.z) === 'secret') { p.state = 'wander'; this.say(p, 'Where\'d you go, chicken?', 2); }
          break;
        default: // wander
          if (!p.goal) { p.goal = this.randomHall(); p.path = []; }
          if (this.walkTo(p, p.goal.x, p.goal.z, dt, 2.8)) { p.goal = null; p.wait = rnd(2, 7); }
      }
      // bullies who don't like you come punch you (all modes)
      if (p.kind === 'bully') {
        p.punchCd -= dt;
        if (p.state !== 'bully' && p.state !== 'approach' && p.state !== 'talking' && p.friend < 0 && p.punchCd <= 0 && m.hiding < 0
          && Math.hypot(m.x - p.x, m.z - p.z) < 11 && lineOfSight(this.school, p.x, p.z, m.x, m.z) && !this.inClass) {
          p.state = 'bully'; p.path = []; p.goal = null;
          this.say(p, pick(['Hey, loser!', 'You again?', 'C\'mere!']), 2);
        }
      }
      // chatty kids
      if (p.kind === 'student' && Math.random() < dt * 0.01 && Math.hypot(m.x - p.x, m.z - p.z) < 8) {
        this.say(p, p.friend > 40 ? pick([`Hi ${this.name}!`, '👋', 'Sit with me at lunch!']) : p.friend < -20 ? pick(['Ugh.', '🙄', 'Go away.']) : pick(['Hi.', 'Did you do the homework?', 'I\'m hungry.']), 2);
      }
    }
    // keep people from standing inside each other
    const all = this.people;
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const a = all[i], b = all[j];
      const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
      if (d > 0.001 && d < 0.6) { const push = (0.6 - d) / 2; a.x -= (dx / d) * push; a.z -= (dz / d) * push; b.x += (dx / d) * push; b.z += (dz / d) * push; }
    }
  }
  private faceMeIfClose(p: Person, dt: number) {
    if (Math.hypot(this.me.x - p.x, this.me.z - p.z) < 4) this.face(p, this.me.x, this.me.z, dt, 4);
  }
  face(p: Person, x: number, z: number, dt: number, k: number) {
    const a = Math.atan2(x - p.x, z - p.z);
    p.dir += angDiff(p.dir, a) * Math.min(1, dt * k);
  }
  private walkDir(p: Person, a: number, sp: number, dt: number) {
    p.dir += angDiff(p.dir, a) * Math.min(1, dt * 10);
    this.slide(p, Math.sin(a) * sp * dt, Math.cos(a) * sp * dt, 0.3);
    p.moving = true;
  }
  /** Walks along a grid path. Returns true once there. */
  walkTo(p: Person, x: number, z: number, dt: number, sp: number, near = 0.25): boolean {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < near) return true;
    const tx = toTile(x), tz = toTile(z), px = toTile(p.x), pz = toTile(p.z);
    if (px === tx && pz === tz || (d < 2.5 && lineOfSight(this.school, p.x, p.z, x, z))) {
      this.walkDir(p, Math.atan2(x - p.x, z - p.z), Math.min(sp, d / dt), dt);
      return false;
    }
    if (!p.path.length || p.t <= 0) {
      p.path = findPath(this.school, px, pz, tx, tz, p.kind === 'teacher' && p.state === 'chase') ?? [];
      p.t = 1.5;
      if (!p.path.length) { p.goal = null; return true; }
    }
    p.t -= dt;
    const n = p.path[0];
    const nx = tileX(n % W), nz = tileX((n / W) | 0);
    if (Math.hypot(nx - p.x, nz - p.z) < 0.5) p.path.shift();
    this.walkDir(p, Math.atan2(nx - p.x, nz - p.z), sp, dt);
    return false;
  }
  private chaseMe(p: Person, sp: number, dt: number): boolean {
    const m = this.me;
    const d = Math.hypot(m.x - p.x, m.z - p.z);
    if (d < 1.05) { this.face(p, m.x, m.z, dt, 8); return true; }
    if (lineOfSight(this.school, p.x, p.z, m.x, m.z)) { this.walkDir(p, Math.atan2(m.x - p.x, m.z - p.z), sp, dt); p.path = []; }
    else this.walkTo(p, m.x, m.z, dt, sp);
    return false;
  }
  /** Tim's page: "bullies should punch you if they don't like you". */
  private bullyPunch(p: Person) {
    p.punchCd = rnd(25, 50) * (p.friend < -50 ? 0.6 : 1);
    p.swing = 0.35;
    const dmg = Math.max(3, 10 - this.me.str / 12);
    this.hurt(dmg);
    this.addMood(-6);
    this.addPop(-1);
    this.emit({ t: 'sfx', name: 'punch' });
    this.fx.push({ x: this.me.x, y: 1.2 * this.scale, z: this.me.z, t: 0, kind: 'hit' });
    this.say(p, pick(['Ha! Got you!', 'Take that!', 'Pow!', 'Loser!']), 2);
    p.state = 'wander'; p.goal = null; p.wait = 1.5;
  }

  // ---------- punching / the bat ----------
  /** F: punch (or swing the bat in Apocalypse). */
  attack() {
    const m = this.me;
    if (m.swing > 0 || m.hiding >= 0 || this.paused) return;
    m.swing = 0.4;
    const bat = this.mode === 'apocalypse';
    this.emit({ t: 'sfx', name: bat ? 'swing' : 'woosh' });
    const reach = bat ? 2.3 : 1.5;
    // zombies first
    for (const z of this.zombies) {
      const d = Math.hypot(z.x - m.x, z.z - m.z);
      if (d > reach) continue;
      const a = Math.atan2(z.x - m.x, z.z - m.z);
      if (Math.abs(angDiff(m.dir, a)) > 1.1) continue;
      z.hp -= (bat ? 1 : 0.5) + m.str / 60;
      z.hit = 0.25;
      this.slide(z, Math.sin(a) * 1.4, Math.cos(a) * 1.4, 0.3);
      this.emit({ t: 'sfx', name: 'bonk' });
      this.fx.push({ x: z.x, y: 1.4, z: z.z, t: 0, kind: 'star' });
    }
    this.zombies = this.zombies.filter((z) => {
      if (z.hp > 0) return true;
      this.stats.zombies++;
      this.fx.push({ x: z.x, y: 0.8, z: z.z, t: 0, kind: 'poof' });
      if (this.stats.zombies % 5 === 0) this.addPop(1);
      return false;
    });
    // then people
    const target = this.people.find((p) => p.kind !== 'staff' && Math.hypot(p.x - m.x, p.z - m.z) < 1.6
      && Math.abs(angDiff(m.dir, Math.atan2(p.x - m.x, p.z - m.z))) < 0.9);
    if (!target) return;
    target.hit = 0.3;
    this.emit({ t: 'sfx', name: 'punch' });
    this.stats.fights++;
    if (target.kind === 'teacher') {
      this.say(target, 'You did NOT just do that!', 2.5);
      this.toast('You punched a teacher!', '😱');
      this.detention();
      return;
    }
    if (target.kind === 'bully') {
      if (m.str > target.str) {
        this.addFriend(target, 6); this.addPop(4);
        this.say(target, pick(['Okay, okay! Sorry!', 'Ow! You\'re strong!', 'Fine, you win!']), 2.5);
        this.slide(target, Math.sin(m.dir) * 1.8, Math.cos(m.dir) * 1.8, 0.3);
        target.state = 'wander'; target.punchCd = 60;
      } else {
        this.addFriend(target, -10);
        this.say(target, 'Was that supposed to hurt?', 2.5);
        target.punchCd = 0; target.state = 'bully';
      }
    } else {
      this.addFriend(target, -25); this.addPop(-3);
      this.say(target, pick(['Ow! Why?!', 'Hey! Not cool!', 'I\'m telling!']), 2.5);
      for (const p of this.people) if (p.kind === 'student' && p !== target && Math.hypot(p.x - m.x, p.z - m.z) < 8) this.addFriend(p, -5);
    }
    // a teacher who sees a fight
    const seen = this.people.find((t) => t.kind === 'teacher' && this.inCone(t, m.x, m.z));
    if (seen && Math.random() < 0.5) { this.say(seen, 'No fighting!', 2); this.detention(); }
  }

  // ---------- zombies (Apocalypse) ----------
  private updateZombies(dt: number) {
    const m = this.me;
    this.zombieT -= dt;
    const max = 5 + Math.min(12, Math.floor(this.grade / 1.5));
    if (this.zombieT <= 0 && this.zombies.length < max) {
      this.zombieT = rnd(3, 6) - Math.min(2, this.grade * 0.1);
      let at = this.randomHall();
      for (let k = 0; k < 10 && Math.hypot(at.x - m.x, at.z - m.z) < 22; k++) at = this.randomHall();
      const look: Look = { skin: pick(['#8fc46a', '#9ccf7a', '#7fb35a']), hair: pick(['#3a3a2a', '#5a4a3a', '#2a2a2a']), hairStyle: pick([0, 1, 2]), shirt: pick(['#6a6a7a', '#7a5a4a', '#4a5a7a']), pants: '#3a3a44', shoes: '#2a2a2a' };
      this.zombies.push({
        id: 'z' + Math.random().toString(36).slice(2, 7), name: 'Zombie', kind: 'zombie', g: 'b', p: 'nice', look, x: at.x, z: at.z, dir: 0, moving: false, walk: rnd(0, 6), running: false,
        path: [], goal: null, state: 'hunt', t: 0, wait: 0, friend: -100, love: 0, isFriend: false, talkedAt: 0, punchCd: 0, hp: 2.5 + this.grade * 0.15, hit: 0, swing: 0,
        str: 0, ath: 0, bubble: '', bubbleT: 0, home: at,
      });
      if (Math.random() < 0.3) this.emit({ t: 'sfx', name: 'groan' });
    }
    const safe = m.hiding >= 0 || this.school.roomOf(m.x, m.z) === 'secret';
    for (const z of this.zombies) {
      z.moving = false;
      z.punchCd -= dt;
      const sp = 2.3 + Math.min(2.2, this.grade * 0.1);
      if (safe) { if (!z.goal) z.goal = this.randomHall(); if (this.walkTo(z, z.goal.x, z.goal.z, dt, sp * 0.7)) z.goal = null; continue; }
      if (this.chaseMe(z, sp, dt) && z.punchCd <= 0) {
        z.punchCd = 1.1; z.swing = 0.35;
        this.hurt(7); this.addMood(-2);
        this.emit({ t: 'sfx', name: 'bite' });
      }
      if (Math.random() < dt * 0.05) this.say(z, pick(['Braaains...', 'Uuurgh', 'Homework...', 'Grrr']), 1.8);
    }
  }

  // ---------- choices (Tim's page: yes / no / skip) ----------
  private maybeChoice() {
    if (this.minutes < this.nextChoice || this.search || this.me.hiding >= 0) return;
    const pr = this.period();
    if (!pr || pr.p.kind === 'class') return;
    this.nextChoice = this.minutes + rnd(55, 110);
    const bullies = this.people.filter((p) => p.kind === 'bully');
    const kids = this.people.filter((p) => p.kind === 'student');
    const opts: { id: ChoiceId; who: Person }[] = [
      { id: 'steal_snacks', who: pick(bullies) }, { id: 'copy_homework', who: pick(kids) }, { id: 'lost_money', who: pick(kids) },
      { id: 'alone', who: pick(kids.filter((k) => k.p === 'shy')) }, { id: 'study', who: pick(kids.filter((k) => k.p === 'smart')) },
      { id: 'lunch_money', who: pick(bullies) },
    ];
    if (pr.p.kind === 'lunch') opts.push({ id: 'sit_lunch', who: pick(kids) }, { id: 'food_fight', who: pick([...kids, ...bullies]) });
    if (this.grade >= 2) opts.push({ id: 'dare', who: pick(kids.filter((k) => k.p === 'funny')) });
    if (this.grade >= 3) opts.push({ id: 'prank', who: pick(bullies) });
    if (this.grade >= 6) {
      const crushes = kids.filter((k) => this.crushable(k) && k.friend >= 25 && k.id !== this.partner);
      if (crushes.length && !this.partner) opts.push({ id: 'note', who: pick(crushes) });
    }
    const c = pick(opts);
    const p = c.who;
    if (!p || p.state === 'room') return;
    p.state = 'approach'; p.path = []; p.goal = null; p.wait = 0;
    (p as Person & { choice?: ChoiceId }).choice = c.id;
  }
  private startChoice(p: Person) {
    const id = (p as Person & { choice?: ChoiceId }).choice!;
    const T: Record<ChoiceId, [string, string, string, string]> = {
      steal_snacks: [`Psst, ${this.name}. Wanna help me steal snacks from the vending machine?`, 'Steal snacks with them', 'Say no', 'Walk away'],
      copy_homework: [`Hey ${this.name}... can I copy your homework?`, 'Let them copy', 'Say no', 'Pretend you didn\'t hear'],
      sit_lunch: ['Want to sit with us at lunch?', 'Sit with them', 'No thanks', 'Ignore'],
      lost_money: [`${p.name} dropped $10 and didn't notice. Give it back?`, 'Give it back', 'Keep it', 'Leave it on the floor'],
      alone: [`${p.name} is all alone and looks sad. Say hi?`, 'Say hi', 'Don\'t', 'Not now'],
      food_fight: ['FOOD FIGHT!!! Are you in?', 'Throw food!', 'Stay out of it', 'Duck under a table'],
      prank: ['Help me put a whoopee cushion on Mr. Pickett\'s chair?', 'Do the prank', 'No way', 'Walk away'],
      dare: [`I dare you to do a cartwheel down the hall, ${this.name}!`, 'Do it!', 'Nope', 'Change the subject'],
      note: [`${p.name} hands you a note: "Do you like me? ☐ Yes ☐ No"`, 'Check Yes', 'Check No', 'Put it in your pocket'],
      study: ['Want to study together?', 'Study together', 'No thanks', 'Maybe later'],
      lunch_money: ['Give me your lunch money. Or else.', 'Give $5', 'No!', 'Run away'],
    };
    const [text, yes, no, skip] = T[id];
    this.emit({ t: 'choice', id, who: p.id, text, opts: [{ label: 'Yes', hint: yes }, { label: 'No', hint: no }, { label: 'Skip', hint: skip }] });
    this.paused = true;
  }
  resolveChoice(id: ChoiceId, who: string, opt: number) {
    const p = this.person(who)!;
    this.paused = false;
    p.state = 'wander'; p.goal = null; p.wait = 2;
    const teacherSees = (chance: number) => Math.random() < chance;
    switch (id) {
      case 'steal_snacks':
        if (opt === 0) {
          this.addFriend(p, 25); this.me.snacks += 2; this.addMood(4);
          this.say(p, 'Hehe, nice!');
          if (teacherSees(0.4)) { this.toast('A teacher saw you steal snacks!', '🚨'); this.detention(); } else this.toast('You got 2 snacks. Nobody saw... this time.', '🍫');
        } else if (opt === 1) { this.addFriend(p, -15); this.say(p, 'Lame.'); if (Math.random() < 0.5) { p.state = 'bully'; p.punchCd = 0; } }
        else this.addFriend(p, -5);
        break;
      case 'copy_homework':
        if (opt === 0) { this.addFriend(p, 12); this.say(p, 'Thanks! You\'re the best!'); if (teacherSees(0.2)) { this.toast('Mrs. Quill noticed the same answers...', '👀'); this.teacherLike.quill = clamp(this.teacherLike.quill - 10); } }
        else if (opt === 1) { this.addFriend(p, -6); this.say(p, 'Fine. Whatever.'); this.teacherLike.pickett = clamp(this.teacherLike.pickett + 3); }
        break;
      case 'sit_lunch':
        if (opt === 0) {
          this.addFriend(p, 10); this.addMood(6);
          for (const q of this.people.filter((k) => k.kind === 'student' && k !== p).slice(0, 2)) this.addFriend(q, 4);
          this.say(p, 'Yay! Scoot over, everybody.');
        } else if (opt === 1) this.addFriend(p, -5);
        break;
      case 'lost_money':
        if (opt === 0) { this.addFriend(p, 15); this.addPop(3); this.say(p, 'Whoa, thanks! That\'s so nice!'); }
        else if (opt === 1) { this.me.money += 10; if (Math.random() < 0.5) { this.addFriend(p, -20); this.say(p, 'Hey! That\'s MY money!'); this.addPop(-3); } }
        break;
      case 'alone':
        if (opt === 0) { this.addFriend(p, 18); this.say(p, 'Oh! H-hi! Thanks for talking to me.'); this.addMood(3); }
        break;
      case 'food_fight':
        if (opt === 0) { this.addPop(8); this.addMood(10); this.say(p, 'SPLAT! Hahaha!'); if (Math.random() < 0.5) { this.toast('Mrs. Dumpling caught you throwing mashed potatoes!', '🥔'); this.detention(); } }
        else if (opt === 1) this.addPop(-2);
        else this.toast('You hid under a table. A meatball flew over your head.', '🍝');
        break;
      case 'prank':
        if (opt === 0) {
          this.addFriend(p, 20); this.addPop(4); this.teacherLike.pickett = clamp(this.teacherLike.pickett - 15);
          this.toast('PFFFFRT! The whole class laughed.', '💨');
          if (Math.random() < 0.4) this.detention();
        } else if (opt === 1) { this.addFriend(p, -10); this.say(p, 'Teacher\'s pet.'); }
        break;
      case 'dare':
        if (opt === 0) { this.addPop(5); this.addFriend(p, 8); if (Math.random() < 0.3) { this.hurt(5); this.toast('You did a cartwheel... into a locker. Ouch!', '🤸'); } else this.toast('Perfect cartwheel! Everyone cheered.', '🤸'); }
        else if (opt === 1) { this.addPop(-1); this.say(p, 'Chicken! Bawk bawk!'); }
        break;
      case 'note':
        if (opt === 0) { p.love = clamp(p.love + 22); this.addFriend(p, 8); this.say(p, '☺️', 2.5); this.fx.push({ x: p.x, y: 2, z: p.z, t: 0, kind: 'heart' }); }
        else if (opt === 1) { p.love = clamp(p.love - 25); this.addFriend(p, -6); this.say(p, 'Oh... okay.'); }
        break;
      case 'study':
        if (opt === 0) { this.me.sp = clamp(this.me.sp + 4); this.addFriend(p, 8); this.me.tired = clamp(this.me.tired + 8); this.advance(20); this.toast('You studied together. +S.P.', '📚'); }
        else if (opt === 1) this.addFriend(p, -3);
        break;
      case 'lunch_money':
        if (opt === 0) { if (this.me.money >= 5) { this.me.money -= 5; this.addFriend(p, 6); this.say(p, 'Pleasure doing business.'); } else { this.say(p, 'You\'re BROKE?!'); p.state = 'bully'; p.punchCd = 0; } }
        else if (opt === 1) { this.addFriend(p, -10); p.state = 'bully'; p.punchCd = 0; }
        else { this.me.x += Math.sin(this.me.dir + Math.PI) * 0; this.toast('Run!', '🏃'); p.punchCd = 4; }
        break;
    }
    this.checkGoal();
  }

  // ---------- talking (Tim's page: talk and more to earn friendship points) ----------
  near(range = 2.2): Person | null {
    let best: Person | null = null, bd = range;
    for (const p of this.people) {
      const d = Math.hypot(p.x - this.me.x, p.z - this.me.z);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }
  talk(p: Person, what: 'chat' | 'joke' | 'snack' | 'compliment' | 'friends' | 'mean' | 'askout' | 'propose' | 'invite' | 'teacher' | 'extra'): string {
    const fresh = this.minutes - p.talkedAt > 60 || p.talkedAt > this.minutes;
    const k = fresh ? 1 : 0.3;
    const loveUp = (n: number) => { if (this.crushable(p) && p.friend > 20) p.love = clamp(p.love + n * k); };
    let line = '';
    switch (what) {
      case 'chat': {
        const g = { nice: 7, shy: 5, funny: 6, sporty: 5, smart: 5 }[p.p] * (p.kind === 'bully' ? 0.5 : 1);
        this.addFriend(p, g * k); loveUp(4); this.addMood(2 * k);
        line = pick(CHAT_LINES);
        break;
      }
      case 'joke': {
        const joke = pick(JOKES);
        const g = p.kind === 'bully' ? 6 : { nice: 6, shy: 3, funny: 11, sporty: 4, smart: -2 }[p.p];
        this.addFriend(p, g * k); loveUp(3);
        this.say(p, g > 5 ? 'HAHAHA!' : g > 0 ? 'Heh.' : 'That\'s not even funny.', 2);
        line = `"${joke}"`;
        break;
      }
      case 'snack':
        this.me.snacks--; this.addFriend(p, p.kind === 'bully' ? 20 : 15); loveUp(6);
        this.say(p, 'Ooh, thanks!', 2); line = 'You shared a snack.';
        break;
      case 'compliment':
        if (p.kind === 'bully') { this.addFriend(p, -3); this.say(p, 'Are you making fun of me?', 2); }
        else { this.addFriend(p, 6 * k); loveUp(5); this.say(p, '☺️ Aww, thanks!', 2); }
        line = pick(['"Cool shoes!"', '"You\'re really smart."', '"Nice drawing!"', '"You\'re so fast at tag!"']);
        break;
      case 'friends':
        if (p.friend >= 50) { p.isFriend = true; this.addPop(4); this.addMood(6); this.say(p, 'Yes! Best friends!', 2.5); line = `${p.name} is now your friend!`; this.emit({ t: 'sfx', name: 'yay' }); }
        else { this.addFriend(p, -3); this.addMood(-3); this.say(p, 'Um... maybe later?', 2.5); line = 'Awkward... (friendship needs to be 50+)'; }
        break;
      case 'mean':
        this.addFriend(p, p.kind === 'bully' ? 4 : -20); this.addPop(p.kind === 'bully' ? 1 : -2);
        this.say(p, p.kind === 'bully' ? 'Ha! You\'re alright.' : 'Wow. Rude.', 2);
        line = pick(['"Your backpack is ugly."', '"Nobody likes you."', '"You smell like cafeteria meatloaf."']);
        break;
      case 'askout':
        if (p.love >= 60 && p.friend >= 40) {
          this.partner = p.id; this.addPop(8); this.addMood(15);
          this.emit({ t: 'cutscene', id: 'partner', who: p.id }); this.paused = true;
          line = `${p.name} said YES!`;
          this.checkGoal();
        } else { p.love = clamp(p.love - 10); this.addMood(-10); this.say(p, p.love < 20 ? 'Ew, no!' : 'Sorry... not yet.', 2.5); line = `${p.name} said no. (Love needs to be 60+, friendship 40+.)`; }
        break;
      case 'propose':
        this.me.ring = false;
        if (p.love >= 70) { this.spouse = p.id; this.partner = p.id; this.emit({ t: 'cutscene', id: 'wedding', who: p.id }); this.paused = true; line = 'YES!!!'; this.checkGoal(); }
        else { this.addMood(-15); p.love = clamp(p.love - 5); this.say(p, 'I... need more time.', 3); line = `${p.name} isn't ready. (Love needs to be 70+.) You kept the ring.`; this.me.ring = true; }
        break;
      case 'invite':
        if (p.friend >= 40) { p.state = 'room'; p.path = []; p.goal = null; this.say(p, 'Your own room? Cool!', 2); line = `${p.name} is heading to your tiny room.`; }
        else { this.say(p, 'Uh... no thanks.', 2); line = 'They need to like you more first (40+).'; }
        break;
      case 'teacher':
        this.teacherLike[p.id] = clamp((this.teacherLike[p.id] ?? 50) + 4 * k);
        this.say(p, pick(['Thank you for asking!', 'Keep up the good work.', 'Don\'t forget your homework!']), 2.5);
        line = pick(['You asked about tomorrow\'s lesson.', 'You said you liked the class.', 'You offered to clean the board.']);
        break;
      case 'extra':
        this.emit({ t: 'extraPrompt', extra: p.extra!, who: p.id });
        break;
    }
    p.talkedAt = this.minutes;
    this.checkGoal();
    return line;
  }

  // ---------- things you use ----------
  /** The locker nearest you, within reach. */
  nearLocker(range = 1.5): Locker | null {
    let best: Locker | null = null, bd = range;
    for (const l of this.school.lockers) { const d = Math.hypot(l.x - this.me.x, l.z - this.me.z); if (d < bd) { bd = d; best = l; } }
    return best;
  }
  nearProp(range = 2): Prop | null {
    let best: Prop | null = null, bd = range;
    const use: string[] = ['vending', 'counter', 'storecounter', 'weights', 'treadmill', 'bench', 'beanbag', 'sofa', 'cot', 'sink', 'fountain', 'shelf', 'crack', 'fridge'];
    for (const p of this.school.props) {
      if (!use.includes(p.kind)) continue;
      if (p.kind === 'shelf' && p.room !== 'library') continue;
      if (p.kind === 'fridge' && p.room !== 'secret') continue;
      let d = Math.hypot(p.x - this.me.x, p.z - this.me.z);
      if (p.kind === 'counter' || p.kind === 'storecounter') d = Math.max(0, d - 2);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }
  openLocker(l: Locker): string {
    if (this.lockersOpened.has(l.i)) return 'You already searched this locker today. (Press Q to hide in it.)';
    this.lockersOpened.add(l.i);
    this.emit({ t: 'sfx', name: 'locker' });
    const loot = this.lockerLoot[l.i];
    if (loot === 2) { this.me.aid++; this.emit({ t: 'sfx', name: 'coin' }); return 'You found a 🩹 first aid kit! (Press H to use it.)'; }
    if (loot === 1) { const n = Math.floor(rnd(1, 26)); this.me.money += n; this.emit({ t: 'sfx', name: 'coin' }); return `You found 💵 $${n}!`; }
    return `You found ${pick(LOCKER_JUNK)}.`;
  }
  /** Q: hide in a locker. Teachers, bullies and zombies can't see you in there. */
  toggleHide() {
    const m = this.me;
    if (m.hiding >= 0) {
      const l = this.school.lockers[m.hiding];
      m.hiding = -1;
      m.x = l.x + Math.sin(l.rot) * 0.9; m.z = l.z + Math.cos(l.rot) * 0.9; m.dir = l.rot;
      this.emit({ t: 'sfx', name: 'locker' });
      return;
    }
    const l = this.nearLocker(1.6);
    if (!l) { this.toast('Get next to a locker to hide in it.', '🚪'); return; }
    m.hiding = l.i; m.sitting = null; m.x = l.x; m.z = l.z; m.dir = l.rot;
    this.emit({ t: 'sfx', name: 'locker' });
  }
  useAid() {
    if (this.me.aid <= 0) { this.toast('No first aid kits. Find them in lockers or buy one at the school store.', '🩹'); return; }
    if (this.me.hp >= 100) { this.toast('You\'re already at full health.', '💚'); return; }
    this.me.aid--; this.me.hp = clamp(this.me.hp + 40);
    this.emit({ t: 'sfx', name: 'heal' });
    this.toast('+40 health', '🩹');
  }
  /** E on a thing. Returns a message to show, or '' when a menu opened. */
  useProp(p: Prop): string {
    const m = this.me;
    switch (p.kind) {
      case 'vending': this.emit({ t: 'shop', kind: 'vending' }); return '';
      case 'counter': {
        const pr = this.period();
        if (!pr || pr.p.kind !== 'lunch') { if (this.minutes < 690) return 'Mrs. Dumpling: "Lunch starts at 11:30, sweetie."'; }
        this.emit({ t: 'shop', kind: 'cafeteria' }); return '';
      }
      case 'storecounter': this.emit({ t: 'shop', kind: 'store' }); return '';
      case 'weights':
      case 'treadmill': {
        // Tim's page: exercise to get buff, but too much exercise lowers your mood
        const pr = this.period();
        if (pr?.p.kind === 'class' && this.inClass) return '';
        const stat = p.kind === 'weights' ? 'str' : 'spd';
        m[stat] = clamp(m[stat] + 0.9);
        m.tired = clamp(m.tired + 2.5); m.hunger = clamp(m.hunger - 1.2);
        if (m.tired > 70) this.addMood(-2.5);
        this.advance(4);
        m.swing = 0.3;
        this.emit({ t: 'sfx', name: 'lift' });
        return p.kind === 'weights' ? `💪 Strength ${Math.floor(m.str)}${m.tired > 70 ? ' (you\'re worn out, mood going down!)' : ''}` : `👟 Speed ${Math.floor(m.spd)}${m.tired > 70 ? ' (you\'re worn out, mood going down!)' : ''}`;
      }
      case 'bench': case 'beanbag': case 'sofa': case 'cot':
        if (m.sitting === p) { m.sitting = null; return ''; }
        m.sitting = p; m.x = p.x + Math.sin(p.rot) * 0.3; m.z = p.z + Math.cos(p.rot) * 0.3; m.dir = p.rot;
        if (p.kind === 'cot' && m.hp < 100) { const n = this.people.find((q) => q.id === 'nurse')!; this.say(n, 'Lie down, dear. I\'ll patch you up.', 2.5); m.hp = clamp(m.hp + 15); }
        return 'Resting... (mood goes up, tiredness goes down). Move to get up.';
      case 'sink':
        m.washT = 120; this.emit({ t: 'sfx', name: 'splash' });
        return 'You washed the mud off your face and hands. You look cleaner!';
      case 'fountain':
        m.hunger = clamp(m.hunger + 2); this.addMood(1); this.emit({ t: 'sfx', name: 'splash' });
        return 'Slurp! Cold water.';
      case 'shelf':
        m.sp = clamp(m.sp + 1.2); this.advance(15); m.tired = clamp(m.tired + 2);
        return `You read ${pick(['"Dragons Don\'t Do Homework"', '"The Big Book of Facts"', '"Mystery at Lunchtime"', '"How Volcanoes Work"', '"101 Jokes for Kids"'])}. +S.P.`;
      case 'fridge':
        if (this.lockersOpened.has(-1)) return 'The fridge is empty until tomorrow.';
        this.lockersOpened.add(-1); m.snacks += 1; m.hunger = clamp(m.hunger + 15);
        return 'You grabbed a snack from your own fridge! 🍪';
      case 'crack':
        if (!m.pickaxe) return 'A cracked wall. With a ⛏️ pickaxe ($1000 at the school store) you could dig a tiny room for you and your friends.';
        this.digHits++;
        this.emit({ t: 'sfx', name: 'dig' });
        m.swing = 0.35;
        this.fx.push({ x: p.x, y: 1, z: p.z, t: 0, kind: 'dust' });
        if (this.digHits >= 8) {
          this.school.dig();
          this.emit({ t: 'cutscene', id: 'room' }); this.paused = true;
          return 'You dug a tiny room! Invite friends there (talk to them).';
        }
        return `⛏️ Digging... ${this.digHits}/8`;
    }
    return '';
  }
  digHits = 0;
  buy(item: Food | (typeof STORE)[number]): string {
    const m = this.me;
    if (m.money < item.cost) return `Not enough money. You need $${item.cost}.`;
    if ('food' in item) {
      if (m.hunger > 95) return 'You\'re too full!';
      m.money -= item.cost; m.hunger = clamp(m.hunger + item.food); this.addMood(item.mood);
      this.emit({ t: 'sfx', name: 'eat' });
      return `${item.icon} Yum! ${item.name}.`;
    }
    if (item.id === 'pickaxe' && m.pickaxe) return 'You already have a pickaxe.';
    if (item.id === 'pickaxe' && this.school.dug) return 'You already dug your room.';
    if (item.id === 'ring' && m.ring) return 'You already have a ring.';
    if (item.id === 'clothes' && m.clothes >= 4) return 'You can\'t get any cleaner!';
    m.money -= item.cost;
    this.emit({ t: 'sfx', name: 'cash' });
    if (item.id === 'aid') m.aid++;
    else if (item.id === 'snack') m.snacks++;
    else if (item.id === 'clothes') { m.clothes++; this.addPop(3); }
    else if (item.id === 'ring') m.ring = true;
    else if (item.id === 'pickaxe') { m.pickaxe = true; return '⛏️ You bought a pickaxe! Dig at the cracked wall in the cafeteria (east side).'; }
    return `Bought ${item.icon} ${item.name}.`;
  }
  get cafeteria() { return CAFETERIA; }
  get vending() { return VENDING; }

  // ---------- goals ----------
  goalDone() { return this.goals.has(this.grade); }
  checkGoal() {
    if (this.goals.has(this.grade)) return;
    const g = this.grade;
    let done = false;
    if (g === 0) done = this.rulesSeen && this.visited.size >= EXPLORE_NEED;
    else if (g <= 5) done = this.friends.length >= 3 && !this.faintedThisYear;
    else if (isLateCollege(g)) done = !!this.spouse;
    else done = !!this.partner;
    if (done) {
      this.goals.add(g);
      this.addPop(5); this.me.money += 20; this.addMood(10);
      this.emit({ t: 'goal' });
    }
  }
  goalProgress(): string {
    const g = this.grade;
    if (g === 0) return `${this.rulesSeen ? '✅' : '⬜'} Rules · 🧭 ${Math.min(EXPLORE_NEED, this.visited.size)}/${EXPLORE_NEED} rooms`;
    if (g <= 5) return `🤝 Friends ${Math.min(3, this.friends.length)}/3${this.faintedThisYear ? ' · 😵 fainted' : ''}`;
    if (isLateCollege(g)) return this.spouse ? '💒 Married!' : this.partner ? `💍 Propose to ${this.person(this.partner)!.name}` : '💗 Find someone';
    if (this.partner) return `💗 ${this.person(this.partner)!.name}`;
    const best = this.people.filter((p) => this.crushable(p)).sort((a, b) => b.love - a.love)[0];
    return best ? `💗 Best: ${best.name} ${Math.floor(best.love)}/60` : '';
  }

  // ---------- day and year ----------
  /** After the "school's out" scene. Returns 'day' | 'year' | 'end'. */
  nextDay(): 'day' | 'year' | 'end' {
    this.day++;
    this.minutes = DAY_START;
    this.handled.clear();
    this.lockersOpened.clear();
    this.rollLockers();
    this.search = null;
    this.zombies = [];
    const m = this.me;
    m.tired = 0; m.hunger = clamp(Math.max(m.hunger, 70)); m.hp = clamp(m.hp + 25); this.addMood(12); m.money += 5; m.washT = 0;
    for (const p of this.people) if (p.state === 'room') p.state = 'wander';
    let res: 'day' | 'year' | 'end' = 'day';
    if (this.day >= DAYS_PER_YEAR) {
      res = this.grade >= LAST_GRADE ? 'end' : 'year';
    }
    this.teleport(tileX(12), tileX(44), Math.PI);
    this.placeForTime(true);
    this.nextChoice = this.minutes + rnd(30, 70);
    return res;
  }
  /** Moves up a grade, after the report card. */
  nextGrade() {
    this.grade++;
    this.day = 0;
    this.stats.years++;
    this.dentist = 0;
    this.faintedThisYear = false;
    this.report = emptyReport();
    this.me.sp = clamp(this.me.sp * 0.85 + 50 * 0.15); // summer: S.P. drifts back toward average
    // kids grow too: bullies get a bit stronger
    for (const p of this.people) if (p.kind === 'bully') p.str = clamp(p.str + 3);
    this.placeForTime(true);
  }
  gradeName() { return gradeName(this.grade); }

  // ---------- P.E.: dodgeball ----------
  private startDodgeball() {
    this.sub = 'dodgeball';
    this.subT = 90;
    const kids = this.people.filter((p) => p.kind === 'student' || p.kind === 'bully');
    const sorted = [...kids].sort((a, b) => b.friend - a.friend);
    const mine = sorted.slice(0, 3), theirs = sorted.slice(-4);
    for (const p of kids) { p.team = -1; p.out = false; p.ball = -1; }
    const cx = tileX(55) + 1;
    mine.forEach((p, i) => { p.team = 0; p.x = cx - 6 + i * 6; p.z = tileX(14); p.state = 'dodge'; p.throwT = rnd(1, 2); });
    theirs.forEach((p, i) => { p.team = 1; p.x = cx - 9 + i * 6; p.z = tileX(6); p.state = 'dodge'; p.throwT = rnd(1, 2); });
    // everyone else watches from the bleachers
    kids.filter((p) => p.team === -1).forEach((p, i) => { p.x = tileX(60) - 0.4; p.z = tileX(8) + 0.5 + i * 1.3; p.state = 'watch'; p.dir = -Math.PI / 2; });
    this.teleport(cx, tileX(16), Math.PI);
    this.balls = [];
    for (let i = 0; i < 5; i++) this.balls.push({ x: cx - 8 + i * 4, y: 0.3, z: tileX(10), vx: 0, vy: 0, vz: 0, owner: null, live: false, team: -1, by: '' });
    this.meOut = false; this.meBall = -1; this.dodgeHits = 0;
    const coach = this.person('bruno')!;
    coach.x = tileX(48) + 0.5; coach.z = tileX(10); coach.dir = Math.PI / 2;
    this.say(coach, 'DODGEBALL! Hit them, don\'t get hit!', 3);
  }
  meOut = false; meBall = -1; dodgeHits = 0;
  readonly MID_Z = tileX(10);
  /** Space / click in dodgeball: throw the ball you hold the way you face. */
  throwBall(aimDir: number) {
    if (this.sub !== 'dodgeball' || this.meBall < 0 || this.meOut) return;
    const b = this.balls[this.meBall];
    const sp = 15 + this.me.str * 0.12;
    b.owner = null; b.live = true; b.team = 0; b.by = 'me';
    b.x = this.me.x + Math.sin(aimDir) * 0.6; b.z = this.me.z + Math.cos(aimDir) * 0.6; b.y = 1.1;
    b.vx = Math.sin(aimDir) * sp; b.vz = Math.cos(aimDir) * sp; b.vy = 2.2;
    this.meBall = -1;
    this.me.swing = 0.35;
    this.emit({ t: 'sfx', name: 'throw' });
  }
  private updateDodge(dt: number, input: { mx: number; mz: number; run: boolean }) {
    this.subT -= dt;
    const gym = ROOMS.find((r) => r.id === 'gym')!;
    const X0 = tileX(gym.x0) - 0.6, X1 = tileX(gym.x1) + 0.6, Z0 = tileX(gym.y0) - 0.6, Z1 = tileX(gym.y1) + 0.6;
    const mid = this.MID_Z;
    // you: stay on your side
    if (!this.meOut) {
      this.movePlayer(dt, input);
      this.me.z = Math.max(mid + 0.6, this.me.z);
    }
    const players = this.people.filter((p) => p.state === 'dodge' && !p.out);
    const teamAlive = (t: number) => players.filter((p) => p.team === t).length + (t === 0 && !this.meOut ? 1 : 0);
    for (const p of players) {
      p.moving = false;
      const side = p.team === 0 ? 1 : -1;
      if (p.ball !== undefined && p.ball >= 0) {
        p.throwT! -= dt;
        const targets: { x: number; z: number }[] = players.filter((q) => q.team !== p.team).map((q) => ({ x: q.x, z: q.z }));
        if (p.team === 1 && !this.meOut) targets.push({ x: this.me.x, z: this.me.z }, { x: this.me.x, z: this.me.z });
        const tg = targets.length ? targets[Math.floor((p.x * 7 + p.z) % targets.length + targets.length) % targets.length] : null;
        if (tg) this.face(p, tg.x, tg.z, dt, 6);
        if (p.throwT! <= 0 && tg) {
          const b = this.balls[p.ball];
          const err = rnd(-0.22, 0.22) * (1.2 - p.ath / 100);
          const a = Math.atan2(tg.x - p.x, tg.z - p.z) + err;
          const sp = 12 + p.str * 0.1;
          b.owner = null; b.live = true; b.team = p.team!; b.by = p.id;
          b.x = p.x + Math.sin(a) * 0.6; b.z = p.z + Math.cos(a) * 0.6; b.y = 1.1;
          b.vx = Math.sin(a) * sp; b.vz = Math.cos(a) * sp; b.vy = 2;
          p.ball = -1; p.swing = 0.35; p.throwT = rnd(1.2, 2.6);
          this.emit({ t: 'sfx', name: 'throw' });
        }
      } else {
        // go get a free ball on your side, or dodge around
        let best = -1, bd = 1e9;
        this.balls.forEach((b, i) => {
          if (b.owner || b.live) return;
          if ((b.z - mid) * side < -0.2) return;
          const d = Math.hypot(b.x - p.x, b.z - p.z);
          if (d < bd) { bd = d; best = i; }
        });
        if (best >= 0) {
          const b = this.balls[best];
          this.walkDir(p, Math.atan2(b.x - p.x, b.z - p.z), 3.8 + p.ath * 0.02, dt);
          if (bd < 0.7) { b.owner = p.id; p.ball = best; p.throwT = rnd(0.5, 1.4); }
        } else {
          if (!p.goal || Math.hypot(p.goal.x - p.x, p.goal.z - p.z) < 0.4) p.goal = { x: rnd(X0 + 2, X1 - 2), z: mid + side * rnd(3, 14) };
          this.walkDir(p, Math.atan2(p.goal.x - p.x, p.goal.z - p.z), 3 + p.ath * 0.02, dt);
        }
      }
      if (p.team === 0) p.z = Math.max(mid + 0.6, p.z); else p.z = Math.min(mid - 0.6, p.z);
    }
    // you pick up a ball by walking over it
    if (!this.meOut && this.meBall < 0) {
      this.balls.forEach((b, i) => {
        if (this.meBall >= 0 || b.owner || b.live) return;
        if (Math.hypot(b.x - this.me.x, b.z - this.me.z) < 0.8) { b.owner = 'me'; this.meBall = i; this.emit({ t: 'sfx', name: 'catch' }); }
      });
    }
    // balls fly
    for (const b of this.balls) {
      if (b.owner) {
        const o = b.owner === 'me' ? this.me : this.person(b.owner)!;
        b.x = o.x + Math.sin(o.dir + 0.6) * 0.45; b.z = o.z + Math.cos(o.dir + 0.6) * 0.45; b.y = 0.9 * this.scale;
        continue;
      }
      b.vy -= 14 * dt;
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      if (b.y < 0.3) { b.y = 0.3; b.vy = Math.abs(b.vy) * 0.45; b.vx *= 0.7; b.vz *= 0.7; if (Math.hypot(b.vx, b.vz) < 5) b.live = false; }
      if (b.x < X0 + 0.3 || b.x > X1 - 0.3) { b.vx *= -0.5; b.x = Math.max(X0 + 0.3, Math.min(X1 - 0.3, b.x)); b.live = false; }
      if (b.z < Z0 + 0.3 || b.z > Z1 - 0.3) { b.vz *= -0.5; b.z = Math.max(Z0 + 0.3, Math.min(Z1 - 0.3, b.z)); b.live = false; }
      if (!b.live) continue;
      // hits
      if (b.team === 1 && !this.meOut && Math.hypot(b.x - this.me.x, b.z - this.me.z) < 0.6 && b.y < 1.8) {
        b.live = false; b.vx *= -0.3; b.vz *= -0.3;
        this.meOut = true; this.me.moving = false;
        this.emit({ t: 'sfx', name: 'bonk' });
        this.fx.push({ x: this.me.x, y: 1.2, z: this.me.z, t: 0, kind: 'star' });
        this.toast('You\'re OUT! Watch the rest from the side.', '🏐');
        this.me.x = tileX(48) + 0.3; this.me.z = tileX(14) + 2;
      }
      for (const p of players) {
        if (p.team === b.team || p.out) continue;
        if (Math.hypot(b.x - p.x, b.z - p.z) < 0.6 && b.y < 1.8) {
          b.live = false; b.vx *= -0.3; b.vz *= -0.3;
          // sometimes they catch it, and the thrower is out instead
          if (Math.random() < 0.12 + p.ath / 600) {
            this.say(p, 'CAUGHT IT!', 1.5);
            const thrower = b.by === 'me' ? null : this.person(b.by);
            if (b.by === 'me' && !this.meOut) { this.meOut = true; this.toast('They caught your ball. You\'re out!', '🧤'); this.me.x = tileX(48) + 0.3; this.me.z = tileX(14) + 2; }
            else if (thrower) { thrower.out = true; this.benchOut(thrower); }
          } else {
            p.out = true; this.benchOut(p);
            this.emit({ t: 'sfx', name: 'bonk' });
            this.fx.push({ x: p.x, y: 1.2, z: p.z, t: 0, kind: 'star' });
            if (b.by === 'me') this.dodgeHits++;
          }
          if (p.ball !== undefined && p.ball >= 0) { const pb = this.balls[p.ball]; pb.owner = null; p.ball = -1; }
        }
      }
    }
    // stop a stuck game: every ball on one side for too long rolls to the middle
    const a = teamAlive(0), bAlive = teamAlive(1);
    if (a === 0 || bAlive === 0 || this.subT <= 0) {
      const won = bAlive === 0 || (a > bAlive && this.subT <= 0);
      for (const p of this.people) if (p.state === 'dodge' || p.state === 'watch') { p.state = 'wander'; p.out = false; p.ball = -1; }
      this.balls = [];
      this.emit({ t: 'dodgeEnd', won, outs: this.dodgeHits });
      this.paused = true;
    }
  }
  private benchOut(p: Person) {
    if (p.ball !== undefined && p.ball >= 0) { this.balls[p.ball].owner = null; p.ball = -1; }
    p.x = tileX(48) + 0.3; p.z = p.team === 0 ? tileX(15) + Math.random() * 4 : tileX(3) + Math.random() * 4;
    this.say(p, pick(['Aw man!', 'No fair!', 'I\'m out!']), 1.5);
  }

  // ---------- Field Day: the race ----------
  racers: Person[] = [];
  raceMeV = 0; raceMeX = 0; raceStart = 0; raceDone: string[] = [];
  startRace() {
    this.sub = 'race';
    this.subT = 3.2; // countdown
    const kids = this.people.filter((p) => p.kind === 'student' || p.kind === 'bully').sort((a, b) => b.ath - a.ath);
    this.racers = [kids[0], kids[2], kids[4], kids[1]].map((p, i) => { p.lane = i + 1; p.raceX = 0; p.state = 'race'; return p; });
    const z0 = tileX(8);
    this.raceStart = tileX(50) + 0.5;
    this.teleport(this.raceStart, z0, Math.PI / 2);
    this.racers.forEach((p) => { p.x = this.raceStart; p.z = z0 + p.lane! * 2.2; p.dir = Math.PI / 2; });
    this.raceMeV = 0; this.raceMeX = 0; this.raceDone = [];
    for (const p of this.people) if ((p.kind === 'student' || p.kind === 'bully') && p.state !== 'race') { p.state = 'watch'; p.x = tileX(60) - 0.4 + rnd(-0.5, 0.5); p.z = tileX(10) + rnd(-4, 4); p.dir = -Math.PI / 2; }
  }
  /** Space / tap in the race. */
  racePress() {
    if (this.sub !== 'race' || this.subT > 0) return;
    this.raceMeV = Math.min(4.6 + this.me.spd * 0.05, this.raceMeV + 1.35);
  }
  private updateRace(dt: number) {
    if (this.subT > 0) { this.subT -= dt; return; }
    this.raceMeV *= Math.exp(-1.6 * dt);
    if (!this.raceDone.includes('me')) {
      this.raceMeX += this.raceMeV * dt;
      this.me.x = this.raceStart + this.raceMeX;
      this.me.moving = this.raceMeV > 0.4; this.me.running = true; this.me.dir = Math.PI / 2;
      if (this.raceMeX >= this.raceLen) this.raceDone.push('me');
    } else this.me.moving = false;
    for (const p of this.racers) {
      if (this.raceDone.includes(p.id)) { p.moving = false; continue; }
      const v = 3.9 + p.ath * 0.024 + this.grade * 0.03 + Math.sin(performance.now() / 300 + p.lane!) * 0.3;
      p.raceX! += v * dt; p.x = this.raceStart + p.raceX!; p.moving = true; p.running = true; p.dir = Math.PI / 2;
      if (p.raceX! >= this.raceLen) this.raceDone.push(p.id);
    }
    if (this.raceDone.includes('me') && (this.raceDone.length >= 2 || this.raceDone.length === this.racers.length + 1)) {
      const place = this.raceDone.indexOf('me') + 1;
      for (const p of this.racers) { p.state = 'wander'; p.running = false; }
      this.sub = 'none';
      this.emit({ t: 'raceEnd', place });
      this.paused = true;
    }
  }
  /** After all three Field Day events. Tim's page: to win field day you get $500. */
  finishFieldDay(wins: number) {
    for (const p of this.people) if (p.state === 'watch' || p.state === 'race') p.state = 'wander';
    this.me.tired = clamp(this.me.tired + 15);
    if (wins >= 2) { this.me.money += 500; this.stats.fieldDays++; this.addPop(10); this.addMood(15); }
    else this.addMood(-3);
    this.minutes = DAY_END - 1;
    this.teleport(tileX(54) + 1, tileX(22), 0);
  }
  /** Skipped Field Day: no detention, no prize. */
  skipFieldDay() { this.toast('You skipped Field Day. No prize this year.', '🏆'); }

  // the cafeteria counter can be used from the side; used by the UI for hints
  hint(): string {
    const m = this.me;
    if (m.hiding >= 0) return 'Hiding in a locker · Q get out';
    if (this.sub === 'dodgeball') return this.meOut ? 'You\'re out. Watching...' : this.meBall >= 0 ? 'Space / click: throw!' : 'Walk over a ball to grab it';
    if (this.sub === 'race') return this.subT > 0 ? 'Get ready...' : 'Tap Space (or the RUN button) as fast as you can!';
    const p = this.near();
    if (p) return `E talk to ${p.name}`;
    const pr = this.nearProp();
    if (pr) {
      const L: Partial<Record<string, string>> = {
        vending: 'E vending machine', counter: 'E buy lunch', storecounter: 'E school store', weights: 'E lift weights (strength)', treadmill: 'E run on the treadmill (speed)',
        bench: 'E sit and rest', beanbag: 'E rest', sofa: 'E rest', cot: 'E lie down (heal + rest)', sink: 'E wash up', fountain: 'E drink', shelf: 'E read a book (+S.P.)',
        crack: m.pickaxe ? 'E dig with the pickaxe!' : 'A cracked wall...', fridge: 'E grab a snack',
      };
      return L[pr.kind] ?? '';
    }
    const l = this.nearLocker();
    if (l) return this.lockersOpened.has(l.i) ? 'Q hide in the locker' : 'E search the locker · Q hide in it';
    return '';
  }
}

export { SECRET, CRACK, TILE };

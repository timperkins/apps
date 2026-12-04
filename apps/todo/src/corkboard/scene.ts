import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Item, Section } from '../model';
import {
  CARD,
  HAND,
  INK,
  PASTELS,
  canvas,
  checkPoints,
  corkCanvas,
  drawCardBase,
  drawNewspaper,
  drawScrap,
  fitText,
  wrapText,
  hash,
  paperBumpCanvas,
  pencilStroke,
  shadowCanvas,
  seeded,
  strikePoints,
} from './draw';

export interface CardData {
  section: Section;
  board: Item[];
  completed: Item[];
}

export interface BoardData {
  date: Date;
  cards: CardData[];
  /** The scrap at the very bottom (default "Sign out"); tapping it calls actions.signOut. */
  bottomLabel?: string;
  /** Whether to show the blank "+ new card" sheet (default true). */
  showAddCard?: boolean;
}

export interface BoardActions {
  setDone(item: Item, done: boolean): void;
  addItem(section: Section, text: string): void;
  editItem(item: Item, text: string): void;
  deleteItem(item: Item): void;
  renameSection(section: Section, title: string): void;
  deleteSection(section: Section): void;
  addSection(title: string): void;
  move(board: Item[], from: number, to: number): void;
  signOut(): void;
}

const DPR = Math.min(window.devicePixelRatio || 1, 2);
// The classic set: red, green, yellow, white and blue.
const PIN_COLORS = ['#d42a24', '#1f9a4c', '#f2cc1f', '#f1efe9', '#1f4fc4'];
const CHECK_MS = 700;
const LONG_PRESS_MS = 300;
const SLOP = 8;
// Unpin and flip, in ms: pull the pin out along its needle, park it in the cork above the card,
// turn the card over, then take the pin back and push it home.
const PIN_OUT = 26; // how far the needle travels out of the hole
const T = { pulled: 200, parked: 400, inCork: 470, flipStart: 450, flipEnd: 1050, unparked: 1130, back: 1300, home: 1440 };
const FLIP_MS = T.home;
// Every pin is pushed in at the same angle: leaning down and to the right, away from the light.
const PIN_LEAN = 0.55;
const PIN_TILT = 0.6;
/** Direction a pin's needle points out of the board (from the hole towards the cap). */
const PIN_AXIS = new THREE.Vector3(Math.sin(PIN_LEAN) * Math.sin(PIN_TILT), -Math.cos(PIN_LEAN) * Math.sin(PIN_TILT), Math.cos(PIN_TILT));
const easeInOut = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
/** Ease out with a little overshoot, like a card that turns over slightly too far and settles. */
const easeOutBack = (t: number, k = 0.9) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 + (k + 1) * Math.pow(t - 1, 3) + k * Math.pow(t - 1, 2));

const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const clamp01 = (t: number) => Math.max(0, Math.min(1, t));

let paperBump: THREE.CanvasTexture | null = null;
/** Shared fibre bump map for every paper surface. */
function paperBumpTexture(): THREE.CanvasTexture {
  if (!paperBump) {
    paperBump = new THREE.CanvasTexture(paperBumpCanvas());
    paperBump.wrapS = paperBump.wrapT = THREE.RepeatWrapping;
    paperBump.repeat.set(2, 2);
  }
  return paperBump;
}

/** Paper material: matte, with fibre relief that catches the light. */
function paperMaterial(map: THREE.Texture, cutout = false): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    map,
    roughness: 0.9,
    metalness: 0,
    bumpMap: paperBumpTexture(),
    bumpScale: 0.6,
    transparent: cutout,
    alphaTest: cutout ? 0.5 : 0,
  });
}

/** Two shadows under a sheet: a tight dark contact shadow and a wide soft one. */
function paperShadows(w: number, h: number, soft: number, opacity = 0.42): [THREE.Mesh, THREE.Mesh] {
  const wide = shadowMesh(w, h, soft, opacity * 0.85);
  wide.position.set(soft * 0.45, -soft * 0.7, -3.2);
  const contact = shadowMesh(w - 2, h - 2, 3, opacity * 0.8);
  contact.position.set(2, -2.5, -3);
  return [wide, contact];
}

function texture(c: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** A gently curled paper plane: the bottom corners lift slightly off the board. Origin top-left. */
function paperGeometry(w: number, h: number, curl: number): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(w, h, 16, Math.max(4, Math.round(h / 40)));
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const xn = pos.getX(i) / w + 0.5;
    const yn = 0.5 - pos.getY(i) / h;
    const lift = Math.pow(clamp01((yn - 0.55) / 0.45), 2) * Math.pow(Math.abs(xn - 0.5) * 2, 1.6);
    pos.setZ(i, lift * curl);
  }
  geo.translate(w / 2, -h / 2, 0);
  geo.computeVertexNormals();
  return geo;
}

function shadowMesh(w: number, h: number, blur: number, opacity: number): THREE.Mesh {
  const pad = blur * 3;
  const geo = new THREE.PlaneGeometry(w + pad * 2, h + pad * 2);
  geo.translate(w / 2, -h / 2, 0);
  const mat = new THREE.MeshBasicMaterial({ map: texture(shadowCanvas(w, h, blur)), transparent: true, opacity, depthWrite: false });
  return new THREE.Mesh(geo, mat);
}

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
  // Generous invisible hit target.
  const hit = new THREE.Mesh(new THREE.SphereGeometry(26, 8, 6), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.z = 12;
  g.add(hit);
  g.userData.hit = hit;
  return g;
}

/** What's being typed on a sheet: drawn straight onto its texture, caret and all. */
interface EditText {
  value: string;
  caret: number;
  placeholder: string;
}

/**
 * Draws typed text with a blinking caret, scrolled sideways so the caret stays in view. The real
 * <input> is invisible: drawing the text onto the paper keeps it on the right line however the
 * page and keyboard move.
 */
function drawEditText(ctx: CanvasRenderingContext2D, edit: EditText, x: number, baseline: number, maxW: number, font: string, now: number) {
  ctx.save();
  ctx.font = font;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  const before = ctx.measureText(edit.value.slice(0, edit.caret)).width;
  const shift = Math.max(0, before - maxW + 6);
  ctx.beginPath();
  ctx.rect(x - 2, baseline - 40, maxW + 4, 54);
  ctx.clip();
  if (edit.value) {
    ctx.fillStyle = INK;
    ctx.fillText(edit.value, x - shift, baseline);
  } else if (edit.placeholder) {
    ctx.fillStyle = 'rgba(38,50,74,0.35)';
    ctx.fillText(edit.placeholder, x, baseline);
  }
  if (Math.floor(now / 530) % 2 === 0) {
    ctx.fillStyle = INK;
    ctx.fillRect(x - shift + before + 1, baseline - 26, 2, 32);
  }
  ctx.restore();
}

const measureCtx = document.createElement('canvas').getContext('2d')!;
const lineCache = new Map<string, string[]>();
const textX = CARD.margin + 10;
/** An item's text wrapped to the ruled lines of a card `w` wide. */
function itemLines(text: string, w: number): string[] {
  const key = `${w}|${text}`;
  let lines = lineCache.get(key);
  if (!lines) {
    measureCtx.font = `500 ${CARD.textSize}px ${HAND}`;
    lines = wrapText(measureCtx, text, w - textX - 14);
    if (lineCache.size > 2000) lineCache.clear();
    lineCache.set(key, lines);
  }
  return lines;
}

interface Row {
  item: Item;
  top: number;
  lines: string[];
}

/** Stacks items down the card, each taking as many ruled lines as its wrapped text needs. */
function layoutRows(items: Item[], w: number): { rows: Row[]; end: number } {
  let top = CARD.titleH;
  const rows = items.map((item) => {
    const lines = itemLines(item.text, w);
    const row = { item, top, lines };
    top += lines.length * CARD.lineH;
    return row;
  });
  return { rows, end: top };
}

type Editing =
  | { kind: 'new'; card: Card }
  | { kind: 'edit'; card: Card; item: Item }
  | { kind: 'title'; card: Card }
  | { kind: 'newCard' };

class Card {
  group = new THREE.Group();
  flipper = new THREE.Group();
  front!: THREE.Mesh;
  back!: THREE.Mesh;
  shadow!: THREE.Mesh;
  contact!: THREE.Mesh;
  curl: number;
  pin: THREE.Group;
  frontCtx!: CanvasRenderingContext2D;
  backCtx!: CanvasRenderingContext2D;
  frontTex!: THREE.CanvasTexture;
  backTex!: THREE.CanvasTexture;
  baseCache: { key: string; front: HTMLCanvasElement; back: HTMLCanvasElement } | null = null;
  w = 0;
  h = 0;
  data!: CardData;
  color: string;
  tilt: number;
  target = new THREE.Vector3();
  velocity = new THREE.Vector3();
  checkAnims = new Map<string, number>();
  rowY = new Map<string, number>();
  dirty = true;
  flipped = false;
  flipStart = -1e9;
  introAt = 0;
  placed = false;
  drag: { item: Item; from: number; to: number; y: number; grab: number } | null = null;
  editingItemId: string | null = null;
  editingTitle = false;
  edit: EditText | null = null;

  constructor(public id: string, index: number) {
    this.color = PASTELS[index % PASTELS.length];
    const h = hash(id);
    this.tilt = ((h % 1000) / 1000 - 0.5) * 0.045;
    this.curl = 7 + ((h >> 10) % 100) / 20;
    this.pin = makePin(PIN_COLORS[h % PIN_COLORS.length]);
    this.group.add(this.flipper, this.pin);
  }

  setSize(w: number, h: number) {
    if (w === this.w && h === this.h) return;
    this.w = w;
    this.h = h;
    for (const m of [this.front, this.back, this.shadow, this.contact]) {
      if (!m) continue;
      m.removeFromParent();
      m.geometry.dispose();
      const mat = m.material as THREE.MeshStandardMaterial;
      mat.map?.dispose();
      mat.dispose();
    }
    const f = canvas(w, h, DPR);
    const b = canvas(w, h, DPR);
    this.frontCtx = f.ctx;
    this.backCtx = b.ctx;
    this.frontTex = texture(f.canvas);
    this.backTex = texture(b.canvas);
    const mat = (map: THREE.Texture) => paperMaterial(map);
    this.front = new THREE.Mesh(paperGeometry(w, h, this.curl), mat(this.frontTex));
    this.front.receiveShadow = true;
    this.back = new THREE.Mesh(paperGeometry(w, h, this.curl), mat(this.backTex));
    this.back.receiveShadow = true;
    // The back faces the other way: rotate it about the card's vertical centre line.
    this.back.geometry.translate(-w, 0, 0);
    this.back.rotation.y = Math.PI;
    this.front.userData.part = 'front';
    this.back.userData.part = 'back';
    this.front.userData.card = this.back.userData.card = this;
    // Pivot the flip around the card's centre.
    this.flipper.position.set(w / 2, -h / 2, 0);
    this.front.position.set(-w / 2, h / 2, 0);
    this.back.position.set(-w / 2, h / 2, 0);
    this.flipper.add(this.front, this.back);
    [this.shadow, this.contact] = paperShadows(w, h, 22, 0.46);
    this.group.add(this.shadow, this.contact);
    this.pin.position.set(w / 2, -16, 1);
    this.pin.userData.hit.userData = { part: 'pin', card: this };
    this.baseCache = null;
    this.dirty = true;
  }

  dispose() {
    this.group.removeFromParent();
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mat = m.material as THREE.MeshStandardMaterial | undefined;
      mat?.map?.dispose();
      mat?.dispose();
    });
  }

  /** Lines needed: every item (wrapped) plus one blank, or the archive on the back, whichever is longer. */
  static heightFor(d: CardData, w: number) {
    const front = layoutRows(d.board, w).end + CARD.lineH;
    const back = layoutRows(d.completed, w).end + CARD.lineH;
    return Math.max(front, back, CARD.titleH + 2 * CARD.lineH) + CARD.bottom;
  }

  /** Index of the row at card-local y (the board's length means the blank line below it). */
  rowAt(y: number, side: 'front' | 'back'): number {
    const { rows } = layoutRows(side === 'front' ? this.data.board : this.data.completed, this.w);
    const i = rows.findIndex((r) => y >= r.top && y < r.top + r.lines.length * CARD.lineH);
    return i >= 0 ? i : y < CARD.titleH ? -1 : rows.length;
  }

  /** Top of the line being edited: an existing item's row, or the blank line below the items. */
  editTop(itemId: string | null): number {
    const { rows, end } = layoutRows(this.data.board, this.w);
    return rows.find((r) => r.item.id === itemId)?.top ?? end;
  }

  /**
   * Where the flip is at `now`: the card's turn (0 = front, 1 = back, overshooting a touch),
   * how far it's lifted off the board (0..1), and the pin's offset from its home position.
   */
  flipState(now: number): { flip: number; lift: number; sway: number; pin: THREE.Vector3 } {
    const t = now - this.flipStart;
    const home = new THREE.Vector3(0, 0, 0);
    if (t >= FLIP_MS) return { flip: this.flipped ? 1 : 0, lift: 0, sway: 0, pin: home };
    // The pin: out along its needle, an arc up to the cork just above the card, in; and back.
    // On the cork just above the card (its top edge is 16 above the pin hole; the cork sits 7 below).
    const park = new THREE.Vector3(0, 16 + 22, -7);
    const out = PIN_AXIS.clone().multiplyScalar(PIN_OUT);
    const pin = new THREE.Vector3();
    const arc = (from: THREE.Vector3, to: THREE.Vector3, u: number) => {
      const e = easeInOut(u);
      return from.clone().lerp(to, e).add(new THREE.Vector3(0, 0, 26 * Math.sin(Math.PI * e)));
    };
    if (t < T.pulled) pin.copy(out).multiplyScalar(easeInOut(t / T.pulled));
    else if (t < T.parked) pin.copy(arc(out, park.clone().add(out), (t - T.pulled) / (T.parked - T.pulled)));
    else if (t < T.inCork) pin.copy(park).addScaledVector(out, 1 - easeInOut((t - T.parked) / (T.inCork - T.parked)));
    else if (t < T.flipEnd) pin.copy(park);
    else if (t < T.unparked) pin.copy(park).addScaledVector(out, easeInOut((t - T.flipEnd) / (T.unparked - T.flipEnd)));
    else if (t < T.back) pin.copy(arc(park.clone().add(out), out, (t - T.unparked) / (T.back - T.unparked)));
    else {
      // Pushed home with a firm press: slightly past flush, then it springs back.
      const u = (t - T.back) / (T.home - T.back);
      const depth = (1 - easeInOut(Math.min(1, u * 1.25))) - 0.06 * Math.sin(Math.PI * clamp01((u - 0.6) / 0.4));
      pin.copy(out).multiplyScalar(depth);
    }
    // The card: lifted off the board, turned over about its middle with a small overshoot,
    // swaying as if held at the edges, and laid back down.
    const u = clamp01((t - T.flipStart) / (T.flipEnd - T.flipStart));
    const turn = easeOutBack(easeInOut(u), 0.6);
    const flip = this.flipped ? turn : 1 - turn;
    const lift = Math.sin(Math.PI * Math.min(1, u * 1.05)) ** 0.8;
    const sway = Math.sin(Math.PI * u) * Math.sin(Math.PI * 2 * u);
    return { flip, lift, sway, pin };
  }

  get animating() {
    return this.checkAnims.size > 0 || this.drag !== null || this.edit !== null;
  }

  private bases() {
    const key = `${this.w}|${this.h}|${this.color}`;
    if (this.baseCache?.key !== key) {
      const f = canvas(this.w, this.h, DPR);
      drawCardBase(f.ctx, this.w, this.h, this.color, hash(this.id), true);
      const b = canvas(this.w, this.h, DPR);
      drawCardBase(b.ctx, this.w, this.h, this.color, hash(this.id) + 1, true);
      this.baseCache = { key, front: f.canvas, back: b.canvas };
    }
    return this.baseCache;
  }

  draw(now: number) {
    const { w, h } = this;
    const bases = this.bases();
    const ctx = this.frontCtx;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(bases.front, 0, 0, w, h);
    ctx.textBaseline = 'alphabetic';
    if (!this.editingTitle) {
      ctx.fillStyle = INK;
      ctx.font = `700 ${CARD.titleSize}px ${HAND}`;
      ctx.fillText(fitText(ctx, this.data.section.title, w - 32), 16, CARD.titleH - 14);
    }
    const order = this.data.board.slice();
    if (this.drag) {
      const [moved] = order.splice(this.drag.from, 1);
      order.splice(this.drag.to, 0, moved);
    }
    const layout = layoutRows(order, w);
    for (const row of layout.rows) {
      const targetY = row.top;
      const prev = this.rowY.get(row.item.id) ?? targetY;
      const y = Math.abs(prev - targetY) < 0.5 ? targetY : prev + (targetY - prev) * 0.3;
      this.rowY.set(row.item.id, y);
      if (this.drag?.item.id === row.item.id) continue;
      this.drawRow(ctx, row.item, y, row.lines, now);
    }
    if (this.drag) {
      const y = this.drag.y - this.drag.grab;
      const lines = itemLines(this.drag.item.text, w);
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.25)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 4;
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fillRect(CARD.margin + 2, y + 2, w - CARD.margin - 8, lines.length * CARD.lineH - 4);
      ctx.restore();
      this.drawRow(ctx, this.drag.item, y, lines, now);
    }
    if (this.rowY.size > order.length * 2) this.rowY.clear();
    if (this.edit) {
      if (this.editingTitle) {
        drawEditText(ctx, this.edit, 16, CARD.titleH - 14, w - 32, `700 ${CARD.titleSize}px ${HAND}`, now);
      } else {
        const top = layout.rows.find((r) => r.item.id === this.editingItemId)?.top ?? layout.end;
        drawEditText(ctx, this.edit, textX, top + CARD.lineH - 11, w - textX - 14, `500 ${CARD.textSize}px ${HAND}`, now);
      }
    }
    this.frontTex.needsUpdate = true;

    // Back: the archive of completed items.
    const bctx = this.backCtx;
    bctx.clearRect(0, 0, w, h);
    bctx.drawImage(bases.back, 0, 0, w, h);
    bctx.fillStyle = INK;
    bctx.font = `700 ${CARD.titleSize}px ${HAND}`;
    bctx.fillText(fitText(bctx, `${this.data.section.title}: done`, w - 32), 16, CARD.titleH - 14);
    if (!this.data.completed.length) {
      bctx.fillStyle = 'rgba(52,54,62,0.5)';
      bctx.font = `500 ${CARD.textSize}px ${HAND}`;
      bctx.fillText('Nothing archived yet', CARD.margin + 10, CARD.titleH + CARD.lineH - 11);
    }
    for (const row of layoutRows(this.data.completed, w).rows) this.drawRow(bctx, row.item, row.top, row.lines, now, true);
    this.backTex.needsUpdate = true;
    this.dirty = false;
  }

  private drawRow(ctx: CanvasRenderingContext2D, item: Item, top: number, lines: string[], now: number, archived = false) {
    if (item.id === this.editingItemId) return;
    const x = textX;
    ctx.font = `500 ${CARD.textSize}px ${HAND}`;
    ctx.fillStyle = item.done ? 'rgba(38,50,74,0.62)' : INK;
    lines.forEach((line, k) => ctx.fillText(line, x, top + k * CARD.lineH + CARD.lineH - 11));
    if (!item.done) return;
    const started = this.checkAnims.get(item.id);
    let p = 1;
    if (started !== undefined && !archived) {
      p = clamp01((now - started) / CHECK_MS);
      if (p >= 1) this.checkAnims.delete(item.id);
    }
    const seed = hash(item.id);
    pencilStroke(ctx, checkPoints(top, seed), p / 0.45, seed);
    // One strike per wrapped line, drawn one after another.
    const strike = (p - 0.45) / 0.55;
    lines.forEach((line, k) => {
      const width = ctx.measureText(line).width;
      const part = strike * lines.length - k;
      pencilStroke(ctx, strikePoints(top + k * CARD.lineH, x, x + width, seed + 3 + k), part, seed + 7 + k, 2.2);
    });
  }
}

export class CorkboardScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  // A fairly wide lens, so pins and curled cards are seen from a slightly different angle as you scroll.
  private camera = new THREE.PerspectiveCamera(46, 1, 10, 20000);
  private key = new THREE.DirectionalLight('#fff3e2', 2.4);
  private cork: THREE.Mesh;
  private corkBump: THREE.Texture;
  private cards = new Map<string, Card>();
  private news: { group: THREE.Group; key: string } = { group: new THREE.Group(), key: '' };
  private addCard = new THREE.Group();
  private drawAddCard: (edit: EditText | null, now: number) => void = () => {};
  private signOut = new THREE.Group();
  private data: BoardData | null = null;
  private width = 0;
  private height = 0;
  private safeTop = 0;
  private raf = 0;
  private clock = new THREE.Clock();
  private raycaster = new THREE.Raycaster();
  private input: HTMLInputElement;
  private editing: Editing | null = null;
  private pointer: { id: number; x: number; y: number; scroll: number; moved: boolean } | null = null;
  private pressTimer = 0;
  private dragCard: Card | null = null;
  private started = performance.now();
  private colW = 0;
  private bottomY = 0;

  constructor(
    private host: HTMLElement,
    private spacer: HTMLElement,
    private actions: BoardActions,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(DPR);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    host.appendChild(this.renderer.domElement);

    this.scene.background = new THREE.Color('#6e4a2c');
    // Soft room reflections, mostly visible on the glossy pins.
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.12;
    pmrem.dispose();
    this.scene.add(new THREE.HemisphereLight('#fff8ee', '#6a4a30', 1.3));
    const key = this.key;
    key.position.set(-350, 500, 800);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.radius = 5;
    key.shadow.blurSamples = 10;
    key.shadow.bias = -0.0004;
    key.shadow.camera.near = 100;
    key.shadow.camera.far = 2500;
    this.scene.add(key, key.target);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.VSMShadowMap;

    const cork = corkCanvas();
    const corkTex = texture(cork.color);
    const corkBump = new THREE.CanvasTexture(cork.bump);
    for (const t of [corkTex, corkBump]) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(4000 / 300, 8000 / 300);
    }
    this.cork = new THREE.Mesh(
      new THREE.PlaneGeometry(4000, 8000),
      new THREE.MeshStandardMaterial({ map: corkTex, bumpMap: corkBump, bumpScale: 2.2, color: '#e6d2bc', roughness: 1 }),
    );
    this.corkBump = corkBump;
    this.cork.receiveShadow = true;
    this.cork.position.z = -6;
    this.scene.add(this.cork);
    this.scene.add(this.news.group, this.addCard, this.signOut);

    const probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;top:0;height:env(safe-area-inset-top);visibility:hidden';
    document.body.appendChild(probe);
    this.safeTop = probe.getBoundingClientRect().height;
    probe.remove();

    this.input = document.createElement('input');
    this.input.className = 'cork-input';
    this.input.maxLength = 500;
    this.input.enterKeyHint = 'done';
    this.input.autocomplete = 'off';
    this.input.style.display = 'none';
    spacer.appendChild(this.input);
    this.input.addEventListener('keydown', this.onKey);
    this.input.addEventListener('blur', this.onBlur);

    // Opening shot: the camera comes into focus as the cards are pinned up.
    host.style.filter = 'blur(14px)';
    host.style.transition = 'filter 650ms ease-out';
    requestAnimationFrame(() => requestAnimationFrame(() => (host.style.filter = 'blur(0px)')));
    setTimeout(() => {
      host.style.filter = '';
      host.style.transition = '';
    }, 900);

    window.addEventListener('resize', this.onResize);
    window.visualViewport?.addEventListener('resize', this.onViewport);
    window.addEventListener('pointerdown', this.onDown);
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('pointercancel', this.onCancel);
    document.addEventListener('touchmove', this.onTouchMove, { passive: false });
    document.addEventListener('touchend', this.onTouchEnd, { passive: false });
    document.addEventListener('visibilitychange', this.onVisibility);
    this.onResize();
    this.loop();
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.onResize);
    window.visualViewport?.removeEventListener('resize', this.onViewport);
    window.removeEventListener('pointerdown', this.onDown);
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('pointercancel', this.onCancel);
    document.removeEventListener('touchmove', this.onTouchMove);
    document.removeEventListener('touchend', this.onTouchEnd);
    document.removeEventListener('visibilitychange', this.onVisibility);
    for (const card of this.cards.values()) card.dispose();
    this.input.remove();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  setData(data: BoardData) {
    this.data = data;
    this.layout();
  }

  // ---- layout ------------------------------------------------------------------------------

  private layout() {
    const data = this.data;
    if (!data) return;
    const colW = Math.min(this.width - 34, 520);
    this.colW = colW;
    const left = -colW / 2;
    let y = -(this.safeTop + 30);

    // Newspaper scrap with today's date.
    const newsW = Math.min(colW * 0.7, 260);
    const newsH = 92;
    const newsKey = `${data.date.toDateString()}|${newsW}`;
    if (this.news.key !== newsKey) {
      this.news.key = newsKey;
      this.clearGroup(this.news.group);
      const { canvas: c, ctx } = canvas(newsW, newsH, DPR);
      drawNewspaper(ctx, newsW, newsH, data.date);
      const mesh = new THREE.Mesh(paperGeometry(newsW, newsH, 5), paperMaterial(texture(c), true));
      mesh.receiveShadow = true;
      const shadow = paperShadows(newsW - 10, newsH - 10, 18, 0.42);
      for (const m of shadow) m.position.x += 5;
      const pin = makePin(PIN_COLORS[0]);
      pin.position.set(newsW / 2, -12, 1);
      this.news.group.add(...shadow, mesh, pin);
      this.news.group.rotation.z = 0.025;
    }
    this.news.group.position.set(-newsW / 2, y, 0);
    y -= newsH + 34;

    const seen = new Set<string>();
    data.cards.forEach((cd, index) => {
      let card = this.cards.get(cd.section.id);
      if (!card) {
        card = new Card(cd.section.id, index);
        this.cards.set(cd.section.id, card);
        this.scene.add(card.group);
        card.introAt = (performance.now() - this.started < 2000 ? 250 : 0) + index * 90;
        card.introAt += performance.now();
      }
      card.color = PASTELS[index % PASTELS.length];
      card.data = cd;
      card.setSize(colW, Card.heightFor(cd, colW));
      card.target.set(left, y, 0);
      card.dirty = true;
      seen.add(cd.section.id);
      y -= card.h + 38;
    });
    for (const [id, card] of this.cards) {
      if (!seen.has(id)) {
        card.dispose();
        this.cards.delete(id);
      }
    }

    // A blank card to start a new one, then Sign out at the very bottom.
    this.addCard.visible = data.showAddCard !== false;
    if (!this.addCard.children.length) {
      const w = 210;
      const h = 74;
      const { canvas: c, ctx } = canvas(w, h, DPR);
      const base = canvas(w, h, DPR);
      drawCardBase(base.ctx, w, h, '#fbfaf4', 3, false);
      const tex = texture(c);
      this.drawAddCard = (edit: EditText | null, now: number) => {
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(base.canvas, 0, 0, w, h);
        if (edit) {
          drawEditText(ctx, edit, 14, h / 2 + 12, w - 28, `600 28px ${HAND}`, now);
        } else {
          ctx.fillStyle = 'rgba(52,54,62,0.6)';
          ctx.font = `600 30px ${HAND}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('+ new card', w / 2, h / 2 + 4);
        }
        tex.needsUpdate = true;
      };
      this.drawAddCard(null, 0);
      const mesh = new THREE.Mesh(paperGeometry(w, h, 4), paperMaterial(tex));
      mesh.receiveShadow = true;
      mesh.userData.part = 'addCard';
      const shadow = paperShadows(w, h, 16, 0.42);
      const pin = makePin(PIN_COLORS[1]);
      pin.position.set(w / 2, -12, 1);
      this.addCard.add(...shadow, mesh, pin);
      this.addCard.rotation.z = -0.03;
      this.addCard.userData.w = w;
    }
    this.addCard.position.set(-this.addCard.userData.w / 2, y, 0);
    if (this.addCard.visible) y -= 74 + 70;

    const label = data.bottomLabel ?? 'Sign out';
    if (this.signOut.userData.label !== label) {
      this.clearGroup(this.signOut);
      this.signOut.userData.label = label;
    }
    if (!this.signOut.children.length) {
      measureCtx.font = `600 25px ${HAND}`;
      const w = Math.ceil(measureCtx.measureText(label).width + 44);
      const h = 50;
      this.signOut.userData.w = w;
      const { canvas: c, ctx } = canvas(w, h, DPR);
      drawScrap(ctx, w, h, label, '#f3efe4', 21);
      const mesh = new THREE.Mesh(paperGeometry(w, h, 3), paperMaterial(texture(c), true));
      mesh.receiveShadow = true;
      mesh.userData.part = 'signOut';
      const shadow = paperShadows(w - 8, h - 8, 12, 0.38);
      for (const m of shadow) m.position.x += 4;
      const pin = makePin(PIN_COLORS[4]);
      pin.position.set(w / 2, -10, 1);
      pin.scale.setScalar(0.8);
      this.signOut.add(...shadow, mesh, pin);
      this.signOut.rotation.z = 0.04;
    }
    this.signOut.position.set(-this.signOut.userData.w / 2, y, 0);
    y -= 50 + 40 + 20;

    this.bottomY = y;
    this.spacer.style.height = `${Math.ceil(-y)}px`;
  }

  private clearGroup(g: THREE.Group) {
    for (const child of [...g.children]) {
      g.remove(child);
      child.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mat = m.material as THREE.MeshStandardMaterial | undefined;
        mat?.map?.dispose();
        mat?.dispose();
      });
    }
  }

  // ---- frame loop -----------------------------------------------------------------------------

  private onResize = () => {
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.renderer.setSize(this.width, this.height);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    // The shadow camera covers the visible board (with margin, since the light comes in at an angle).
    const sc = this.key.shadow.camera;
    sc.left = -this.width * 0.75;
    sc.right = this.width * 0.75;
    sc.top = this.height * 0.75;
    sc.bottom = -this.height * 0.75;
    sc.updateProjectionMatrix();
    this.layout();
  };

  private onViewport = () => {
    // The keyboard finished opening (or closing): one scroll, only if the line is now hidden.
    if (this.editing) this.keepEditInView();
  };

  private onVisibility = () => {
    cancelAnimationFrame(this.raf);
    if (document.visibilityState === 'visible') {
      this.clock.getDelta();
      this.loop();
    }
  };

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const now = performance.now();
    const dist = this.height / 2 / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    // When the iOS keyboard opens, Safari pans the visual viewport without scrolling the page,
    // which drags fixed elements (the canvas) out of line with the document (the input).
    // Follow the visual viewport so the board and the input stay together.
    const vv = window.visualViewport;
    const panY = vv ? vv.offsetTop : 0;
    const panX = vv ? vv.offsetLeft : 0;
    const transform = panX || panY ? `translate(${panX}px, ${panY}px)` : '';
    if (this.host.style.transform !== transform) this.host.style.transform = transform;
    const camY = -window.scrollY - panY - this.height / 2;
    this.camera.position.set(0, camY, dist);
    this.camera.lookAt(0, camY, 0);
    this.key.position.set(-350, camY + 500, 800);
    this.key.target.position.set(0, camY, 0);
    // The cork stays put relative to the page: move the plane with the camera, slide its texture.
    this.cork.position.y = camY;
    const map = (this.cork.material as THREE.MeshStandardMaterial).map!;
    map.offset.y = (camY / 8000) * map.repeat.y;
    this.corkBump.offset.y = map.offset.y;

    for (const card of this.cards.values()) {
      const g = card.group;
      if (!card.placed) {
        // Intro: hold above the board, then drop in and get pinned.
        if (now < card.introAt) {
          g.position.set(card.target.x, card.target.y + 40, 260);
          g.rotation.z = card.tilt * 4;
          card.pin.position.set(card.w / 2, -16, 1).addScaledVector(PIN_AXIS, PIN_OUT * 2);
          card.pin.visible = false;
          if (card.dirty) card.draw(now);
          continue;
        }
        card.placed = true;
        card.pin.visible = true;
      }
      const acc = card.target.clone().sub(g.position).multiplyScalar(170);
      card.velocity.addScaledVector(acc, dt);
      card.velocity.multiplyScalar(Math.exp(-17 * dt));
      g.position.addScaledVector(card.velocity, dt);
      // The board is solid: a dropping card stops flat against it instead of overshooting into it.
      if (g.position.z < 0) {
        g.position.z = 0;
        card.velocity.z = 0;
      }
      const straighten = this.editing && 'card' in this.editing && this.editing.card === card;
      g.rotation.z = THREE.MathUtils.lerp(g.rotation.z, straighten ? 0 : card.tilt, 0.18);

      const fs = card.flipState(now);
      const flip = fs.flip;
      card.flipper.rotation.y = flip * Math.PI;
      card.flipper.rotation.x = fs.sway * 0.08;
      card.flipper.rotation.z = fs.sway * 0.03;
      card.flipper.position.z = fs.lift * 60;
      // The shadow narrows as the card turns edge-on and spreads as it lifts.
      const across = Math.max(0.12, Math.abs(Math.cos(flip * Math.PI)));
      const lift = fs.lift;
      card.shadow.scale.set(across, 1, 1);
      card.shadow.position.set(10 + 14 * lift + (card.w / 2) * (1 - across), -15 - 18 * lift, -3.2);
      (card.shadow.material as THREE.MeshBasicMaterial).opacity = 0.4 * Math.max(0, 1 - lift * 2.5);
      // While it's lifted off the board, the card casts a real shadow instead.
      const casting = lift > 0.02;
      if (card.front.castShadow !== casting) card.front.castShadow = card.back.castShadow = casting;
      card.contact.scale.set(across, 1, 1);
      card.contact.position.set(2 + (card.w / 2) * (1 - across), -2.5, -3);
      (card.contact.material as THREE.MeshBasicMaterial).opacity = 0.34 * Math.max(0, 1 - lift * 3);
      // Pin: pressed in after the intro drop, pulled out while the card flips.
      const sinceIntro = (now - card.introAt) / 260;
      const introPull = 1 - ease(clamp01(sinceIntro - 0.6));
      card.pin.position.set(card.w / 2, -16, 1).add(fs.pin).addScaledVector(PIN_AXIS, introPull * PIN_OUT);

      if (card.dirty || card.animating) card.draw(now);
    }

    if (this.editing) {
      const input = this.input;
      const edit: EditText = {
        value: input.value,
        caret: input.selectionStart ?? input.value.length,
        placeholder: this.editing.kind === 'newCard' ? 'Card title' : '',
      };
      if (this.editing.kind === 'newCard') this.drawAddCard(edit, now);
      else this.editing.card.edit = edit;
    }
    if (this.dragCard) this.autoScroll();
    this.renderer.render(this.scene, this.camera);
  };

  private autoScroll() {
    const p = this.pointer;
    if (!p) return;
    const edge = 90;
    if (p.y < edge) window.scrollBy(0, -Math.ceil((edge - p.y) / 6));
    else if (p.y > this.height - edge) window.scrollBy(0, Math.ceil((p.y - (this.height - edge)) / 6));
  }

  // ---- hit testing ----------------------------------------------------------------------------

  private hit(clientX: number, clientY: number) {
    const ndc = new THREE.Vector2((clientX / this.width) * 2 - 1, -(clientY / this.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const targets: THREE.Object3D[] = [this.addCard, this.signOut].filter((g) => g.visible);
    for (const card of this.cards.values()) targets.push(card.pin.userData.hit, card.front, card.back);
    for (const h of this.raycaster.intersectObjects(targets, true)) {
      const part = h.object.userData.part as string | undefined;
      if (!part) continue;
      const card = h.object.userData.card as Card | undefined;
      if (part === 'front' || part === 'back') {
        const uv = h.uv!;
        return { part, card: card!, x: uv.x * card!.w, y: (1 - uv.y) * card!.h };
      }
      return { part, card, x: 0, y: 0 };
    }
    return null;
  }


  // ---- input ------------------------------------------------------------------------------------

  private onDown = (e: PointerEvent) => {
    if (!e.isPrimary || e.target === this.input) return;
    this.pointer = { id: e.pointerId, x: e.clientX, y: e.clientY, scroll: window.scrollY, moved: false };
    clearTimeout(this.pressTimer);
    const h = this.hit(e.clientX, e.clientY);
    if (h?.part === 'front' && h.card && !this.editing) {
      const card = h.card;
      const row = card.rowAt(h.y, 'front');
      const item = card.data.board[row];
      if (item && h.x > CARD.margin) {
        this.pressTimer = window.setTimeout(() => {
          if (!this.pointer || this.pointer.moved) return;
          const grab = h.y - card.editTop(item.id);
          card.drag = { item, from: row, to: row, y: h.y, grab };
          this.dragCard = card;
          navigator.vibrate?.(10);
        }, LONG_PRESS_MS);
      }
    }
  };

  private onMove = (e: PointerEvent) => {
    const p = this.pointer;
    if (!p || e.pointerId !== p.id) return;
    p.x = e.clientX;
    p.y = e.clientY;
    const card = this.dragCard;
    if (card?.drag) {
      // Card-local y of the pointer (cards are nearly upright, so ignore their slight tilt).
      const localY = -(window.scrollY + e.clientY) - card.group.position.y;
      card.drag.y = -localY;
      // Its new slot: how many of the other rows have their middle above the dragged row's middle.
      const dragged = card.drag.item;
      const middle = card.drag.y - card.drag.grab + (itemLines(dragged.text, card.w).length * CARD.lineH) / 2;
      const others = layoutRows(card.data.board.filter((i) => i.id !== dragged.id), card.w).rows;
      card.drag.to = others.filter((r) => r.top + (r.lines.length * CARD.lineH) / 2 < middle).length;
      return;
    }
    if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > SLOP || Math.abs(window.scrollY - p.scroll) > 4) {
      p.moved = true;
      clearTimeout(this.pressTimer);
    }
  };

  private onUp = (e: PointerEvent) => {
    const p = this.pointer;
    if (!p || e.pointerId !== p.id) return;
    clearTimeout(this.pressTimer);
    this.pointer = null;
    const card = this.dragCard;
    if (card?.drag) {
      const { from, to } = card.drag;
      card.drag = null;
      this.dragCard = null;
      card.dirty = true;
      if (from !== to) this.actions.move(card.data.board, from, to);
      return;
    }
    if (p.moved || Math.abs(window.scrollY - p.scroll) > 4) return;
    if (this.editing) return; // The input's blur handles this tap.
    this.tap(e.clientX, e.clientY);
  };

  private onCancel = () => {
    clearTimeout(this.pressTimer);
    this.pointer = null;
    if (this.dragCard) {
      this.dragCard.drag = null;
      this.dragCard.dirty = true;
      this.dragCard = null;
    }
  };

  /** Set when a tap has just focused the input, until that touch's end event. */
  private focusedByTap = false;

  /**
   * The input isn't under the finger, so the mouse events the browser synthesizes after a touch
   * would move focus to the page and close the keyboard straight away. Cancelling the touchend
   * that started an edit stops them.
   */
  private onTouchEnd = (e: TouchEvent) => {
    if (this.focusedByTap) {
      this.focusedByTap = false;
      if (e.cancelable) e.preventDefault();
      // Focus again inside the touchend itself, which iOS always treats as a user gesture for
      // raising the keyboard.
      if (this.editing) this.input.focus({ preventScroll: true });
    }
  };

  private onTouchMove = (e: TouchEvent) => {
    if (this.dragCard) e.preventDefault();
  };

  private tap(clientX: number, clientY: number) {
    const h = this.hit(clientX, clientY);
    if (!h) return;
    const now = performance.now();
    if (h.part === 'signOut') return this.actions.signOut();
    if (h.part === 'addCard') return this.startEditing({ kind: 'newCard' });
    const card = h.card!;
    if (h.part === 'pin') {
      if (now - card.flipStart < FLIP_MS) return;
      card.flipped = !card.flipped;
      card.flipStart = now;
      return;
    }
    if (h.part === 'back') {
      const item = card.data.completed[card.rowAt(h.y, 'back')];
      if (item && h.y > CARD.titleH) this.actions.setDone(item, false);
      return;
    }
    if (h.y < CARD.titleH) return this.startEditing({ kind: 'title', card });
    const item = card.data.board[card.rowAt(h.y, 'front')];
    if (!item) return this.startEditing({ kind: 'new', card });
    if (h.x <= CARD.margin) {
      if (!item.done) card.checkAnims.set(item.id, now);
      else card.checkAnims.delete(item.id);
      card.dirty = true;
      this.actions.setDone(item, !item.done);
      return;
    }
    this.startEditing({ kind: 'edit', card, item });
  }

  private startEditing(editing: Editing) {
    this.editing = editing;
    const input = this.input;
    input.value = editing.kind === 'edit' ? editing.item.text : editing.kind === 'title' ? editing.card.data.section.title : '';
    input.placeholder = editing.kind === 'newCard' ? 'Card title' : editing.kind === 'new' ? '' : '';
    input.style.display = 'block';
    if (editing.kind === 'edit') editing.card.editingItemId = editing.item.id;
    if (editing.kind === 'title') editing.card.editingTitle = true;
    if ('card' in editing) editing.card.dirty = true;
    // Focus inside the tap so iOS raises the keyboard. The input is invisible and fixed at the top
    // of the screen (see .cork-input), where the keyboard never covers it, so iOS has no reason to
    // scroll or pan the page; keepEditInView makes the one scroll that's needed, if any.
    input.focus({ preventScroll: true });
    this.focusedByTap = true;
    setTimeout(() => (this.focusedByTap = false), 500);
  }

  private onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      this.input.value = this.editing?.kind === 'edit' ? this.editing.item.text : '';
      this.input.blur();
    }
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const ed = this.editing;
    if (ed?.kind === 'new' && this.input.value.trim()) {
      // Keep the keyboard up and move to the next blank line.
      this.actions.addItem(ed.card.data.section, this.input.value.trim());
      this.input.value = '';
      requestAnimationFrame(this.keepEditInView);
      return;
    }
    this.input.blur();
  };

  /** Document y of the line being edited. */
  private editLineY(): number | null {
    const ed = this.editing;
    if (!ed) return null;
    if (ed.kind === 'newCard') return -this.addCard.position.y + 37;
    const card = ed.card;
    if (ed.kind === 'title') return -card.group.position.y + CARD.titleH / 2;
    return -card.group.position.y + card.editTop(ed.kind === 'edit' ? ed.item.id : null) + CARD.lineH / 2;
  }

  /** Once the keyboard is up, scroll so the line being edited sits in the visible area above it. */
  private keepEditInView = () => {
    const y = this.editLineY();
    if (y === null) return;
    const vv = window.visualViewport;
    const top = window.scrollY + (vv?.offsetTop ?? 0);
    const visible = vv?.height ?? this.height;
    if (y < top + 70 || y > top + visible - 70) this.scrollTo(Math.max(0, y - visible * 0.45 - (vv?.offsetTop ?? 0)));
  };

  /** A quick (180 ms) eased scroll; the browser's own smooth scroll is slow and can't be tuned. */
  private scrollAnim = 0;
  private scrollTo(target: number) {
    cancelAnimationFrame(this.scrollAnim);
    const from = window.scrollY;
    const start = performance.now();
    const step = () => {
      const t = Math.min(1, (performance.now() - start) / 180);
      window.scrollTo(0, from + (target - from) * (1 - Math.pow(1 - t, 3)));
      if (t < 1) this.scrollAnim = requestAnimationFrame(step);
    };
    step();
  }

  private onBlur = () => {
    const ed = this.editing;
    if (!ed) return;
    const text = this.input.value.trim();
    this.editing = null;
    this.input.style.display = 'none';
    if ('card' in ed) {
      ed.card.editingItemId = null;
      ed.card.editingTitle = false;
      ed.card.edit = null;
      ed.card.dirty = true;
    } else {
      this.drawAddCard(null, 0);
    }
    if (ed.kind === 'new') {
      if (text) this.actions.addItem(ed.card.data.section, text);
    } else if (ed.kind === 'edit') {
      if (!text) this.actions.deleteItem(ed.item);
      else if (text !== ed.item.text) this.actions.editItem(ed.item, text);
    } else if (ed.kind === 'title') {
      if (!text) this.actions.deleteSection(ed.card.data.section);
      else if (text !== ed.card.data.section.title) this.actions.renameSection(ed.card.data.section, text);
    } else if (text) {
      this.actions.addSection(text);
    }
  };
}


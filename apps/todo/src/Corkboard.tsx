import {
  Fragment,
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { CARD, HAND, PASTELS, canvas, corkCanvas, drawScrap } from './corkboard/draw';
import { PIN_COLORS, PIN_HOLE, PIN_SIZE, pinImage } from './corkboard/pins';
import { demoApi, demoMe, useDemoBoard, useDemoPrefs, useDemoProfiles } from './demo';
import { flushSync } from 'react-dom';
import { logOut } from './firebase';
import { DEFAULT_BOARD, nextMoveOff, partitionItems, type Board, type Item, type Scope, type Section } from './model';
import { runSeeds } from './seed';
import * as store from './store';
import type { ItemState } from './store';

const DEMO = import.meta.env.DEV && new URLSearchParams(location.search).has('demo');
const api = DEMO ? demoApi : store;
const useBoardData = DEMO ? useDemoBoard : store.useBoard;
const useProfiles = DEMO ? useDemoProfiles : store.useProfiles;
const usePrefs = DEMO ? useDemoPrefs : store.usePrefs;
const myEmail = DEMO ? demoMe : store.me;

/** `list` in the order of `keys` (as the person arranged it); anything not listed keeps its place after. */
function inOrder<T>(list: T[], keys: string[] | undefined, key: (t: T) => string): T[] {
  if (!keys?.length) return list;
  const at = new Map(keys.map((k, i) => [k, i]));
  return list
    .map((t, i) => ({ t, i, k: at.get(key(t)) }))
    .sort((a, b) => (a.k ?? keys.length + a.i) - (b.k ?? keys.length + b.i))
    .map((x) => x.t);
}
const DPR = Math.min(window.devicePixelRatio || 1, 2);
const LONG_PRESS_MS = 300;
const FLIP_MS = 1440;

interface Actions {
  setState(item: Item, state: ItemState): void;
  /** Adds an item (at the bottom, or at `order`) and returns its id. */
  addItem(section: Section, text: string, order?: number): string;
  editItem(item: Item, text: string): void;
  deleteItem(item: Item): void;
  renameSection(section: Section, title: string): void;
  recolorSection(section: Section, paper: string): void;
  /** Returns false if the person cancelled. */
  deleteSection(section: Section): boolean;
  addSection(title: string): void;
  move(board: Item[], from: number, to: number): void;
}

interface CardData {
  section: Section;
  board: Item[];
  completed: Item[];
}

const ART_FONTS = ['600 25px "Caveat"'];

/** Resolves once the handwriting font is ready (or after 2.5s), for drawing on canvases. */
function useFontsReady(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let done = false;
    const finish = () => !done && ((done = true), setReady(true));
    Promise.all(ART_FONTS.map((f) => document.fonts.load(f))).then(finish, finish);
    const timer = setTimeout(finish, 2500);
    return () => clearTimeout(timer);
  }, []);
  return ready;
}

/** The current time, re-read whenever a completed item is due to move off the board. */
function useNow(due: (now: number) => number | null): number {
  const [now, setNow] = useState(() => Date.now());
  const next = due(now);
  useEffect(() => {
    const wait = Math.min(next === null ? Infinity : next - Date.now() + 50, 60_000);
    const timer = setTimeout(() => setNow(Date.now()), Math.max(wait, 0));
    const onVisible = () => document.visibilityState === 'visible' && setNow(Date.now());
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [now, next]);
  return now;
}

let corkUrl = '';
/** Each board is cork of a different brown: a tint laid over the same cork texture. */
const SHADES = [
  'rgb(70 40 15 / 0.22)',
  'rgb(205 160 105 / 0.30)',
  'rgb(25 14 6 / 0.45)',
  'rgb(120 50 25 / 0.32)',
  'rgb(160 130 90 / 0.38)',
  'rgb(45 30 18 / 0.30)',
];
/** Index-tab colours. */
const TAB_COLORS = ['#d9534f', '#e9b949', '#4a90c2', '#5aa469', '#9b6fc1', '#e8823a', '#e07aa5', '#8a9aa8'];
/** Paper colours to pick from for a card: the pastels it gets by default, plus white. */
const PAPERS = [...PASTELS, '#f7f4ec'];

/** Google photos by email, for the avatars. */
const Photos = createContext<Record<string, string>>({});

/**
 * A tiny round Google photo of whoever wrote something: from their profile, else the one saved with
 * what they wrote. Their initial only if neither is known or the photo won't load.
 */
function Avatar({ email, photo, className = '' }: { email?: string; photo?: string; className?: string }) {
  const photos = useContext(Photos);
  const src = (email && photos[email]) || photo || '';
  const [failed, setFailed] = useState('');
  if (!email) return null;
  return src && failed !== src ? (
    <img className={`avatar ${className}`} src={src} alt="" referrerPolicy="no-referrer" title={email} onError={() => setFailed(src)} />
  ) : (
    <span className={`avatar initial ${className}`} title={email}>
      {email[0].toUpperCase()}
    </span>
  );
}

/**
 * Turns text selection off from the moment a long press might start until the finger lifts, so
 * holding a tab, card header or item margin never starts selecting text (or shows the magnifier)
 * on iPhone. Lifting the finger, or the page starting to scroll, turns it back on.
 */
function noSelectUntilRelease() {
  const block = (e: Event) => e.preventDefault();
  document.body.classList.add('no-select');
  document.addEventListener('selectstart', block);
  const done = () => {
    document.body.classList.remove('no-select');
    document.removeEventListener('selectstart', block);
    window.removeEventListener('pointerup', done, true);
    window.removeEventListener('pointercancel', done, true);
  };
  window.addEventListener('pointerup', done, true);
  window.addEventListener('pointercancel', done, true);
}

/** Clears any text selection, once something has been picked up. */
function clearSelection() {
  window.getSelection()?.removeAllRanges();
}

/** A card or tab picked up by a long press and being dragged along its row or column. */
interface ListDrag {
  from: number;
  to: number;
  /** How far it has moved, in pixels. */
  d: number;
  start: number;
  moved: boolean;
  /** Where each one started along the axis, and its size. */
  spans: { pos: number; size: number }[];
  gap: number;
}

/**
 * Drag to reorder along one axis, after a long press has picked something up. `begin` measures the
 * elements and starts following the finger; `onRelease` gets where it was dropped.
 */
function useListDrag(axis: 'x' | 'y', onRelease: (moved: boolean, from: number, to: number) => void) {
  const [drag, setDragState] = useState<ListDrag | null>(null);
  const current = useRef<ListDrag | null>(null);
  const setDrag = (g: ListDrag | null) => {
    current.current = g;
    setDragState(g);
  };
  const release = useRef(onRelease);
  release.current = onRelease;
  const coord = (e: { pageX: number; pageY: number }) => (axis === 'x' ? e.pageX : e.pageY);

  const begin = (els: HTMLElement[], from: number, start: number, capture?: { el: Element; pointerId: number }) => {
    const spans = els.map((el) => {
      const r = el.getBoundingClientRect();
      return axis === 'x' ? { pos: r.left + window.scrollX, size: r.width } : { pos: r.top + window.scrollY, size: r.height };
    });
    const gap = spans.length > 1 ? spans[1].pos - spans[0].pos - spans[0].size : 0;
    try {
      if (capture) capture.el.setPointerCapture(capture.pointerId);
    } catch {
      /* the pointer is gone */
    }
    navigator.vibrate?.(10);
    clearSelection();
    setDrag({ from, to: from, d: 0, start, moved: false, spans, gap });
  };

  useEffect(() => {
    if (!drag) return;
    const preventScroll = (e: TouchEvent) => e.preventDefault();
    const onMove = (e: PointerEvent) => {
      const g = current.current;
      if (!g) return;
      const d = coord(e) - g.start;
      const me = g.spans[g.from];
      const middle = me.pos + d + me.size / 2;
      let to = 0;
      g.spans.forEach((sp, i) => {
        if (i !== g.from && sp.pos + sp.size / 2 < middle) to++;
      });
      setDrag({ ...g, d, to, moved: g.moved || Math.abs(d) > 6 });
      if (axis === 'y') {
        const edge = 80;
        if (e.clientY < edge) window.scrollBy(0, -8);
        else if (e.clientY > window.innerHeight - edge) window.scrollBy(0, 8);
      }
    };
    // Released inside the pointer event, so what it opens (a keyboard) counts as part of the tap.
    const onUp = () => {
      const g = current.current;
      setDrag(null);
      if (g) release.current(g.moved, g.from, g.to);
    };
    document.addEventListener('touchmove', preventScroll, { passive: false });
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      document.removeEventListener('touchmove', preventScroll);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [drag !== null]); // eslint-disable-line react-hooks/exhaustive-deps

  /** The offset for element i: the one picked up follows the finger, the others make room. */
  const offset = (i: number): number => {
    if (!drag) return 0;
    if (i === drag.from) return drag.d;
    const room = drag.spans[drag.from].size + drag.gap;
    if (drag.from < drag.to && i > drag.from && i <= drag.to) return -room;
    if (drag.from > drag.to && i >= drag.to && i < drag.from) return room;
    return 0;
  };
  return { drag, begin, offset };
}

/** The list with the item at `from` moved to `to`. */
function reordered<T>(list: T[], from: number, to: number): T[] {
  const next = list.slice();
  const [m] = next.splice(from, 1);
  next.splice(to, 0, m);
  return next;
}

/** True while `on`, and for a moment after, so a tap that ends a text edit still lands on a swatch. */
function useLinger(on: boolean, ms = 500): boolean {
  const [shown, setShown] = useState(on);
  useEffect(() => {
    if (on) return setShown(true);
    const timer = setTimeout(() => setShown(false), ms);
    return () => clearTimeout(timer);
  }, [on, ms]);
  return on || shown;
}

/** A row of colour dots. */
function Swatches({ colors, value, onPick, className = '' }: { colors: string[]; value: string; onPick: (c: string) => void; className?: string }) {
  return (
    <div className={`swatches ${className}`} role="radiogroup" aria-label="Colour">
      {colors.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={c === value}
          aria-label={c}
          className={`swatch${c === value ? ' on' : ''}`}
          style={{ background: c }}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onPick(c)}
        />
      ))}
    </div>
  );
}
/** Cork board background on the page itself. */
function useCorkPage() {
  useEffect(() => {
    if (!corkUrl) corkUrl = corkCanvas().color.toDataURL('image/jpeg', 0.85);
    document.body.style.setProperty('--cork', `url(${corkUrl})`);
    document.body.classList.add('corkboard');
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#000000');
    return () => document.body.classList.remove('corkboard');
  }, []);
}

/** A canvas drawn once with `draw` (again when the fonts arrive or the size changes). */
function Art({ w, h, draw, className }: { w: number; h: number; draw: (ctx: CanvasRenderingContext2D) => void; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const fontsReady = useFontsReady();
  useLayoutEffect(() => {
    const el = ref.current!;
    const { canvas: c } = canvas(w, h, DPR);
    el.width = c.width;
    el.height = c.height;
    const ctx = el.getContext('2d')!;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, w, h);
    draw(ctx);
  });
  void fontsReady;
  return <canvas ref={ref} className={className} style={{ width: w, height: h }} />;
}

/** A push pin, with its needle at (x, y) in the parent. */
function Pin({ color, x, y, className, scale = 1 }: { color: string; x: number | string; y: number; className?: string; scale?: number }) {
  const src = useMemo(() => pinImage(color), [color]);
  const style: CSSProperties = {
    left: typeof x === 'number' ? x - PIN_HOLE.x * scale : `calc(${x} - ${PIN_HOLE.x * scale}px)`,
    top: y - PIN_HOLE.y * scale,
    width: PIN_SIZE * scale,
    height: PIN_SIZE * scale,
  };
  return <img className={`pin ${className ?? ''}`} src={src} alt="" draggable={false} style={style} />;
}

function Scrap({ label, onClick }: { label: string; onClick: () => void }) {
  const fontsReady = useFontsReady();
  const w = useMemo(() => {
    const ctx = canvas(1, 1, 1).ctx;
    ctx.font = `600 25px ${HAND}`;
    return Math.ceil(ctx.measureText(label).width + 44);
  }, [label, fontsReady]);
  const h = 50;
  return (
    <button type="button" className="scrap" style={{ width: w, height: h }} onClick={onClick}>
      <Art w={w} h={h} draw={(ctx) => drawScrap(ctx, w, h, label, '#f3efe4', 21)} />
      <Pin color={PIN_COLORS[4]} x={w / 2} y={9} scale={0.65} />
      <span className="sr-only">{label}</span>
    </button>
  );
}

/** Grows a textarea to fit its text, so long items wrap onto more (tighter) lines. */
function fit(el: HTMLTextAreaElement | null) {
  if (!el) return;
  el.style.height = '0px';
  el.style.height = `${Math.max(CARD.lineH, el.scrollHeight)}px`;
}

/** A pencil check in the margin, or a red X for an item crossed off without being done. */
function Check({ animate, skipped = false }: { animate: boolean; skipped?: boolean }) {
  return (
    <svg className={`check${skipped ? ' x' : ''}${animate ? ' drawing' : ''}`} viewBox="0 0 54 40" aria-hidden="true">
      {skipped ? (
        <>
          <path d="M18 10 L23 17 L36 32" pathLength={1} />
          <path className="second" d="M38 9 L30 18 L17 31" pathLength={1} />
        </>
      ) : (
        <path d="M15 21 L22 30 L26 32 L41 10 L47 5" pathLength={1} />
      )}
    </svg>
  );
}

/** Spaces tidied, ends trimmed. */
const clean = (text: string) => text.replace(/\s+/g, ' ').trim();
/** How long typing pauses before an edit is saved. */
const SAVE_MS = 400;

/**
 * Hands typing over from a blank line to the item it just created, so the cursor carries on in
 * the item's own field. `from` is the blank line's field, still holding what's been typed so far.
 */
interface Handoff {
  id: string;
  from: HTMLTextAreaElement;
}

function ItemRow({
  item,
  actions,
  justChecked,
  onCheck,
  onPressStart,
  style,
  lifted,
  who,
  handoff,
  onHandedOff,
  onEnter,
}: {
  /** Show the writer's avatar (on cards written by more than one person). */
  who: boolean;
  item: Item;
  actions: Actions;
  justChecked: boolean;
  onCheck: () => void;
  onPressStart: (e: ReactPointerEvent<HTMLButtonElement>) => void;
  style?: CSSProperties;
  lifted: boolean;
  handoff: Handoff | null;
  onHandedOff: () => void;
  /** Return pressed on a line with text: open a blank line under this one. */
  onEnter: () => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const timer = useRef(0);
  // Show changes made elsewhere, unless this line is being edited.
  useLayoutEffect(() => {
    const el = ref.current!;
    if (document.activeElement !== el && el.value !== item.text) el.value = item.text;
    fit(el);
  }, [item.text]);
  useEffect(() => {
    // Re-measure when the width changes or the handwriting font arrives: measured in the fallback
    // font, a line can wrap that won't once the narrower font draws, leaving an empty second line.
    const onResize = () => fit(ref.current);
    window.addEventListener('resize', onResize);
    document.fonts.addEventListener('loadingdone', onResize);
    void document.fonts.ready.then(onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      document.fonts.removeEventListener('loadingdone', onResize);
      clearTimeout(timer.current);
    };
  }, []);

  // Saves what's typed so far (an emptied line is only taken down when editing ends).
  const save = () => {
    clearTimeout(timer.current);
    const text = clean(ref.current?.value ?? '');
    if (text && text !== item.text) actions.editItem(item, text);
  };
  const saveSoon = () => {
    clearTimeout(timer.current);
    timer.current = window.setTimeout(save, SAVE_MS);
  };

  // Just made from a blank line: take over its text and the cursor.
  const takeOver = handoff?.id === item.id;
  useLayoutEffect(() => {
    if (!takeOver || !handoff) return;
    const el = ref.current!;
    const typed = handoff.from.value;
    handoff.from.value = '';
    fit(handoff.from);
    if (typed.trim()) el.value = typed;
    fit(el);
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
    if (clean(el.value) !== item.text) saveSoon();
    onHandedOff();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [takeOver]);

  const finish = () => {
    clearTimeout(timer.current);
    const el = ref.current!;
    const text = clean(el.value);
    if (!text) actions.deleteItem(item);
    else if (text !== item.text) actions.editItem(item, text);
    el.value = text || item.text;
    fit(el);
  };

  return (
    <li data-id={item.id} className={`row${item.done ? ' done' : ''}${item.skipped ? ' skipped' : ''}${lifted ? ' lifted' : ''}`} style={style}>
      <button
        type="button"
        className="margin"
        aria-label={item.skipped ? 'Put back on the list' : item.done ? 'Cross off as not done' : 'Mark done'}
        onClick={onCheck}
        onPointerDown={onPressStart}
      >
        {item.done && <Check key={item.skipped ? 'x' : 'check'} animate={justChecked} skipped={item.skipped} />}
      </button>
      {who && (
        <span className="who">
          <Avatar email={item.createdBy} photo={item.createdByPhoto} />
        </span>
      )}
      <textarea
        ref={ref}
        className="line"
        rows={1}
        defaultValue={item.text}
        maxLength={500}
        enterKeyHint="enter"
        autoComplete="off"
        spellCheck={false}
        onInput={(e) => {
          fit(e.currentTarget);
          saveSoon();
        }}
        onBlur={finish}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            if (!clean(e.currentTarget.value)) {
              // Nothing on the line: done editing (the empty item is taken down on blur).
              e.currentTarget.blur();
              return;
            }
            save();
            onEnter();
          } else if (e.key === 'Escape') {
            e.currentTarget.value = item.text;
            e.currentTarget.blur();
          }
        }}
      />
    </li>
  );
}

/**
 * A blank ruled line: the one under the items, or one opened under an item by pressing return.
 * The first letter typed makes the item, which then takes over the typing.
 */
function BlankLine({
  section,
  actions,
  who,
  order,
  autoFocus = false,
  onCreated,
  onLeave,
}: {
  section: Section;
  actions: Actions;
  who: boolean;
  /** Where the new item goes; the bottom if not given. */
  order?: number;
  autoFocus?: boolean;
  onCreated: (handoff: Handoff) => void;
  onLeave?: () => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const made = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (autoFocus) ref.current!.focus();
  }, [autoFocus]);
  return (
    <li className="row blank">
      <span className="margin" />
      {who && <span className="who" />}
      <textarea
        ref={ref}
        className="line"
        rows={1}
        maxLength={500}
        enterKeyHint="enter"
        autoComplete="off"
        spellCheck={false}
        aria-label={`New item in ${section.title}`}
        onInput={(e) => {
          const el = e.currentTarget;
          fit(el);
          // Wait for the item already made to take over, rather than making another.
          if (!clean(el.value) || (made.current && el.value)) return;
          made.current = actions.addItem(section, clean(el.value), order);
          onCreated({ id: made.current, from: el });
        }}
        onFocus={() => (made.current = null)}
        onBlur={() => onLeave?.()}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          // Return on an empty line: done, so put the keyboard away.
          if (!clean(e.currentTarget.value)) e.currentTarget.blur();
        }}
      />
    </li>
  );
}

function TitleField({ section, actions, onEditing }: { section: Section; actions: Actions; onEditing: (on: boolean) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    if (document.activeElement !== el) el.value = section.title;
  }, [section.title]);
  return (
    <input
      ref={ref}
      className="title"
      defaultValue={section.title}
      maxLength={200}
      enterKeyHint="done"
      autoComplete="off"
      spellCheck={false}
      onFocus={() => onEditing(true)}
      onBlur={(e) => {
        onEditing(false);
        const el = e.currentTarget;
        const text = el.value.trim();
        if (!text) {
          if (!actions.deleteSection(section)) el.value = section.title;
        } else if (text !== section.title) actions.renameSection(section, text);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
        if (e.key === 'Escape') {
          e.currentTarget.value = section.title;
          e.currentTarget.blur();
        }
      }}
    />
  );
}

interface Drag {
  id: string;
  from: number;
  to: number;
  dy: number;
  startY: number;
  /** Top and height of each row when the drag started, in page coordinates. */
  rows: { top: number; h: number }[];
}

function Card({
  data,
  index,
  actions,
  shift = 0,
  lifted = false,
  onHold,
  onInsert,
  firstCard = false,
}: {
  firstCard?: boolean;
  /** Tapping a + above (0) or below (1) the card puts a new card there; none while reordering. */
  onInsert?: (where: 0 | 1) => void;
  data: CardData;
  index: number;
  actions: Actions;
  /** How far the card is moved while cards are being reordered. */
  shift?: number;
  /** This card is the one picked up. */
  lifted?: boolean;
  /** A long press on the header picked the card up. */
  onHold: (startY: number, capture: { el: Element; pointerId: number }) => void;
}) {
  const { section, board, completed } = data;
  const [flipped, setFlipped] = useState(false);
  const [turning, setTurning] = useState(0); // a counter, so each flip restarts the pin's animation
  const [busy, setBusy] = useState(false);
  const [checked, setChecked] = useState<string | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const press = useRef<{ timer: number; fired: boolean } | null>(null);
  const [editingTitle, setEditingTitle] = useState(false);
  // A blank line opened under an item by pressing return, and an item about to take over typing.
  const [blankAfter, setBlankAfter] = useState<string | null>(null);
  const [handoff, setHandoff] = useState<Handoff | null>(null);
  const openBlankAfter = (id: string) => flushSync(() => setBlankAfter(id));
  const orderAfter = (i: number) => (board[i + 1] ? (board[i].order + board[i + 1].order) / 2 : board[i].order + 1);
  const picking = useLinger(editingTitle);
  // Long-press the header (title) to pick the card up and drag it to a new place.
  const hold = useRef(0);
  const heldAt = useRef(0);
  const startHold = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary || document.activeElement?.closest('.title-row') === e.currentTarget) return;
    const el = e.currentTarget;
    const { pointerId, pageY } = e;
    noSelectUntilRelease();
    clearTimeout(hold.current);
    hold.current = window.setTimeout(() => {
      heldAt.current = Date.now();
      clearSelection();
      onHold(pageY, { el, pointerId });
    }, LONG_PRESS_MS);
  };
  const endHold = () => clearTimeout(hold.current);
  useEffect(() => {
    if (!lifted && heldAt.current) heldAt.current = Date.now();
  }, [lifted]);
  const paper = section.paper ?? PASTELS[index % PASTELS.length];
  // Who put the card up: recorded on newer cards; for older ones, whoever wrote its first item.
  const all = [...board, ...completed];
  const first = [...all].sort((a, b) => a.order - b.order).find((i) => i.createdBy);
  const creator = section.createdBy ?? first?.createdBy;
  const creatorPhoto = section.createdBy ? section.createdByPhoto : first?.createdByPhoto;
  const mixed = new Set(all.map((i) => i.createdBy).filter(Boolean)).size > 1;

  const flip = () => {
    if (busy) return;
    setBusy(true);
    setFlipped((f) => !f);
    setTurning((t) => t + 1);
    setTimeout(() => setBusy(false), FLIP_MS);
  };

  // Long-press the margin to pick an item up, then drag it to a new place.
  const startPress = (index: number) => (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (!e.isPrimary) return;
    const button = e.currentTarget;
    const pointerId = e.pointerId;
    const startY = e.pageY;
    const state = { timer: 0, fired: false };
    press.current = state;
    noSelectUntilRelease();
    state.timer = window.setTimeout(() => {
      state.fired = true;
      clearSelection();
      const rows = [...listRef.current!.querySelectorAll<HTMLElement>(':scope > li.row[data-id]')].map((li) => {
        const r = li.getBoundingClientRect();
        return { top: r.top + window.scrollY, h: r.height };
      });
      try {
        button.setPointerCapture(pointerId);
      } catch {
        /* the pointer is gone */
      }
      navigator.vibrate?.(10);
      setDrag({
        id: board[index].id,
        from: index,
        to: index,
        dy: 0,
        startY,
        rows,
      });
    }, LONG_PRESS_MS);
    const cancel = () => {
      clearTimeout(state.timer);
      button.removeEventListener('pointerup', cancel);
      button.removeEventListener('pointercancel', cancel);
    };
    button.addEventListener('pointerup', cancel);
    button.addEventListener('pointercancel', cancel);
  };

  useEffect(() => {
    if (!drag) return;
    const preventScroll = (e: TouchEvent) => e.preventDefault();
    const onMove = (e: PointerEvent) => {
      setDrag((d) => {
        if (!d) return d;
        const dy = e.pageY - d.startY;
        const me = d.rows[d.from];
        const middle = me.top + dy + me.h / 2;
        let to = 0;
        d.rows.forEach((r, i) => {
          if (i !== d.from && r.top + r.h / 2 < middle) to++;
        });
        return { ...d, dy, to };
      });
      const edge = 80;
      if (e.clientY < edge) window.scrollBy(0, -8);
      else if (e.clientY > window.innerHeight - edge) window.scrollBy(0, 8);
    };
    const onUp = () => {
      setDrag((d) => {
        if (d && d.from !== d.to) actions.move(board, d.from, d.to);
        return null;
      });
    };
    document.addEventListener('touchmove', preventScroll, { passive: false });
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      document.removeEventListener('touchmove', preventScroll);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [drag !== null]); // eslint-disable-line react-hooks/exhaustive-deps

  const rowStyle = (i: number): CSSProperties | undefined => {
    if (!drag) return undefined;
    if (i === drag.from) return { transform: `translateY(${drag.dy}px)` };
    const h = drag.rows[drag.from].h;
    if (drag.from < drag.to && i > drag.from && i <= drag.to) return { transform: `translateY(${-h}px)` };
    if (drag.from > drag.to && i >= drag.to && i < drag.from) return { transform: `translateY(${h}px)` };
    return undefined;
  };

  const showFront = !flipped || busy;
  const showBack = flipped || busy;
  const style = {
    '--paper': paper,
    animationDelay: `${index * 90}ms`,
    transform: shift ? `translateY(${shift}px)` : undefined,
  } as CSSProperties;

  return (
    <section className={`card${busy ? ' turning' : ''}${flipped ? ' flipped' : ''}${drag ? ' dragging' : ''}${lifted ? ' lifted' : ''}`} style={style}>
      <div className="sheet">
        <div className={`face front${showFront ? '' : ' off'}`}>
          <div
            className="title-row"
            onPointerDown={startHold}
            onPointerUp={endHold}
            onPointerCancel={endHold}
            onPointerLeave={endHold}
            onContextMenu={(e) => e.preventDefault()}
            onFocusCapture={(e) => {
              // Letting go of a picked-up card isn't a tap on its title.
              if (lifted || Date.now() - heldAt.current < 600) (e.target as HTMLElement).blur();
            }}
          >
            <Avatar email={creator} photo={creatorPhoto} />
            <TitleField section={section} actions={actions} onEditing={setEditingTitle} />
          </div>
          {picking && <Swatches className="card-swatches" colors={PAPERS} value={paper} onPick={(c) => actions.recolorSection(section, c)} />}
          <ul ref={listRef}>
            {board.map((item, i) => (
              <Fragment key={item.id}>
                <ItemRow
                  handoff={handoff}
                  onHandedOff={() => {
                    setHandoff(null);
                    setBlankAfter(null);
                  }}
                  onEnter={() => openBlankAfter(item.id)}
                  item={item}
                  actions={actions}
                  justChecked={checked === item.id}
                  lifted={drag?.id === item.id}
                  who={mixed}
                  style={rowStyle(i)}
                  onPressStart={startPress(i)}
                  onCheck={() => {
                    if (press.current?.fired) return;
                    // Tap to check off, again for a red X (not done, but off the list), again to reset.
                    const next: ItemState = item.skipped ? 'open' : item.done ? 'skipped' : 'done';
                    setChecked(next === 'open' ? null : item.id);
                    actions.setState(item, next);
                  }}
                />
                {blankAfter === item.id && (
                  <BlankLine
                    section={section}
                    actions={actions}
                    who={mixed}
                    order={orderAfter(i)}
                    autoFocus
                    onCreated={setHandoff}
                    onLeave={() => setBlankAfter((b) => (b === item.id && !handoff ? null : b))}
                  />
                )}
              </Fragment>
            ))}
            <BlankLine section={section} actions={actions} who={mixed} onCreated={setHandoff} />
          </ul>
        </div>
        <div className={`face back${showBack ? '' : ' off'}`} aria-label={`${section.title}: done`}>
          <div className="title">{section.title}: done</div>
          <ul>
            {completed.length === 0 && <li className="row empty">Nothing archived yet</li>}
            {completed.map((item) => (
              <li key={item.id} className={`row done${item.skipped ? ' skipped' : ''}`}>
                <button type="button" className="restore" onClick={() => actions.setState(item, 'open')}>
                  <span className="margin">
                    <Check animate={false} skipped={item.skipped} />
                  </span>
                  <span className="line">{item.text}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
      {onInsert && firstCard && <InsertButton where="above" onClick={() => onInsert(0)} />}
      {onInsert && <InsertButton where="below" onClick={() => onInsert(1)} />}
      <button type="button" className="pin-button" aria-label={flipped ? 'Show the list' : 'Show what is done'} onClick={flip}>
        <Pin key={turning} color={PIN_COLORS[hashId(section.id) % PIN_COLORS.length]} x={28} y={22} className={turning ? 'unpin' : ''} />
      </button>
    </section>
  );
}

function hashId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** A small brown + in the gap between cards: puts a new card there. Takes no room of its own. */
function InsertButton({ where, onClick }: { where: 'above' | 'below' | 'alone'; onClick: () => void }) {
  return (
    <button type="button" className={`insert ${where}`} aria-label="Put a card here" onClick={onClick}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 5v14M5 12h14" />
      </svg>
    </button>
  );
}

/** A blank card put up by tapping a +: name it to keep it. */
function NewCard({ onAdd, onDone }: { onAdd: (title: string) => void; onDone: () => void }) {
  const ref = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => ref.current?.focus(), []);
  return (
    <div className="new-card">
      <input
        ref={ref}
        placeholder="Name the card"
        maxLength={200}
        enterKeyHint="done"
        autoComplete="off"
        spellCheck={false}
        aria-label="New card title"
        onBlur={(e) => {
          const text = e.currentTarget.value.trim();
          e.currentTarget.value = '';
          if (text) onAdd(text);
          onDone();
        }}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
      <Pin color={PIN_COLORS[1]} x="50%" y={12} />
    </div>
  );
}

/**
 * The signed-out board: one pinned scrap (sign in, or switch account when the signed-in account
 * isn't on the list), with any message under it.
 */
export function SignInBoard({ label, onTap, message }: { label: string; onTap: () => void; message?: string | null }) {
  useCorkPage();
  return (
    <main className="board-panel" style={{ '--shade': SHADES[0] } as CSSProperties}>
      <div className="board">
        <Scrap label={label} onClick={onTap} />
        {message && <p className="cork-message">{message}</p>}
      </div>
    </main>
  );
}

const boardKey = (b: Pick<Board, 'id' | 'scope'>) => `${b.scope}:${b.id}`;

function Lock() {
  return (
    <svg className="lock" viewBox="0 0 12 14" aria-label="Private">
      <rect x="1" y="6" width="10" height="7.5" rx="1.5" />
      <path d="M3.3 6V4.2a2.7 2.7 0 0 1 5.4 0V6" fill="none" />
    </svg>
  );
}

/** Index tabs along the top: tap one to show its board, tap the open one to rename it, + for a new board. */
function Tabs({
  boards,
  active,
  adding,
  onSelect,
  onRename,
  onAdd,
  onRecolor,
  onReorder,
  menu,
  colorOf,
  band,
}: {
  band: string;
  /** A board's tab colour (its own pick, else one by its place in the shared order). */
  colorOf: (b: Board) => string;
  onReorder: (list: Board[]) => void;
  /** The ⋯ menu, at the right end of the tabs. */
  menu: ReactNode;
  onRecolor: (b: Board, color: string) => void;
  boards: Board[];
  active: Board | null;
  adding: boolean;
  onSelect: (b: Board) => void;
  onRename: (b: Board, title: string) => void;
  onAdd: () => void;
}) {
  // Which board's name is being edited (by key). Long-press any tab to edit it; tapping the open
  // tab does too.
  const [renaming, setRenaming] = useState<string | null>(null);
  // The colour dots show while a tab's name is being edited (and a moment after, for the tap).
  const editing = useRef<Board | null>(null);
  const picking = useLinger(renaming !== null);
  if (renaming) editing.current = boards.find((b) => boardKey(b) === renaming) ?? null;
  const tabColor = colorOf;
  const picked = picking ? editing.current : null;
  // Long-press a tab to pick it up: drag it to reorder, or let go where it is to rename it.
  const navRef = useRef<HTMLElement>(null);
  const press = useRef(0);
  const justHeld = useRef(false);
  const { drag, begin, offset } = useListDrag('x', (moved, from, to) => {
    justHeld.current = true;
    setTimeout(() => (justHeld.current = false), 400);
    if (moved) {
      if (from !== to) onReorder(reordered(boards, from, to));
      return;
    }
    // Open the editor as the finger lifts, so the keyboard comes up as part of the tap.
    const b = boards[from];
    flushSync(() => {
      onSelect(b);
      setRenaming(boardKey(b));
    });
  });
  const startPress = (i: number, e: ReactPointerEvent<HTMLButtonElement>) => {
    if (!e.isPrimary) return;
    const el = e.currentTarget;
    const { pointerId, pageX } = e;
    noSelectUntilRelease();
    clearTimeout(press.current);
    press.current = window.setTimeout(() => {
      clearSelection();
      const tabs = [...navRef.current!.querySelectorAll<HTMLElement>(':scope > [data-key]')];
      begin(tabs, i, pageX, { el, pointerId });
    }, LONG_PRESS_MS);
  };
  const cancelPress = () => clearTimeout(press.current);
  return (
    <div className="tabs-bar">
      <div className="tabs-row">
        <nav ref={navRef} className={`tabs${drag ? ' dragging' : ''}`} aria-label="Boards" style={{ '--band': band } as CSSProperties}>
          {boards.map((b, i) => {
            const on = !adding && active !== null && boardKey(b) === boardKey(active);
            const shift = offset(i);
            const style = { '--tab': tabColor(b), transform: shift ? `translateX(${shift}px)` : undefined } as CSSProperties;
            if (on && renaming === boardKey(b)) {
              return (
                <span key={boardKey(b)} data-key={boardKey(b)} className="tab on" style={style}>
                  <input
                    autoFocus
                    defaultValue={b.title}
                    maxLength={80}
                    enterKeyHint="done"
                    aria-label="Board name"
                    size={Math.max(4, b.title.length + 1)}
                    onInput={(e) => (e.currentTarget.size = Math.max(4, e.currentTarget.value.length + 1))}
                    onBlur={(e) => {
                      setRenaming(null);
                      onRename(b, e.currentTarget.value.trim());
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur();
                      if (e.key === 'Escape') {
                        e.currentTarget.value = b.title;
                        e.currentTarget.blur();
                      }
                    }}
                  />
                </span>
              );
            }
            return (
              <button
                key={boardKey(b)}
                type="button"
                data-key={boardKey(b)}
                className={`tab${on ? ' on' : ''}${drag?.from === i ? ' lifted' : ''}`}
                style={style}
                aria-current={on ? 'page' : undefined}
                onPointerDown={(e) => startPress(i, e)}
                onPointerUp={cancelPress}
                onPointerCancel={cancelPress}
                onPointerLeave={cancelPress}
                onContextMenu={(e) => e.preventDefault()}
                onClick={() => {
                  if (justHeld.current || renaming === boardKey(b)) return;
                  if (on) setRenaming(boardKey(b));
                  else onSelect(b);
                }}
              >
                {b.scope === 'private' && <Lock />}
                {b.title}
              </button>
            );
          })}
          <button type="button" className={`tab add${adding ? ' on' : ''}`} aria-label="New board" onClick={onAdd}>
            +
          </button>
        </nav>
        {menu}
      </div>
      {picked && (
        <Swatches
          className="tab-swatches"
          colors={TAB_COLORS}
          value={tabColor(boards.find((b) => boardKey(b) === boardKey(picked)) ?? picked)}
          onPick={(c) => onRecolor(picked, c)}
        />
      )}
    </div>
  );
}

/** Name a new board and choose whether both of you see it or only you. */
function NewBoardForm({ onCreate, onCancel }: { onCreate: (title: string, scope: Scope) => void; onCancel: () => void }) {
  const [scope, setScope] = useState<Scope>('shared');
  return (
    <form
      className="new-board"
      onSubmit={(e) => {
        e.preventDefault();
        const title = (new FormData(e.currentTarget).get('title') as string).trim();
        if (title) onCreate(title, scope);
      }}
    >
      <Pin color={PIN_COLORS[2]} x="50%" y={14} />
      <label className="new-board-title">
        <span>New board</span>
        <input name="title" placeholder="Name" maxLength={80} autoComplete="off" spellCheck={false} enterKeyHint="done" required />
      </label>
      <fieldset>
        <legend>Who sees it</legend>
        <label className={scope === 'shared' ? 'on' : ''}>
          <input type="radio" name="scope" checked={scope === 'shared'} onChange={() => setScope('shared')} />
          Shared
        </label>
        <label className={scope === 'private' ? 'on' : ''}>
          <input type="radio" name="scope" checked={scope === 'private'} onChange={() => setScope('private')} />
          <Lock /> Just me
        </label>
      </fieldset>
      <div className="new-board-buttons">
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="add-board">
          Add board
        </button>
      </div>
    </form>
  );
}

/**
 * While typing on a phone, a round check button floats at the top right; tapping it puts the
 * keyboard away (edits are already saved as they're typed).
 */
function KeyboardDone() {
  const [typing, setTyping] = useState(false);
  const [top, setTop] = useState(0);
  useEffect(() => {
    const isField = (t: EventTarget | null) => t instanceof HTMLTextAreaElement || t instanceof HTMLInputElement;
    const onIn = (e: FocusEvent) => isField(e.target) && setTyping(true);
    const onOut = () => setTimeout(() => setTyping(isField(document.activeElement)), 0);
    // With the keyboard up iOS can scroll the visible area away from the top of the page, so follow it.
    const vv = window.visualViewport;
    const onView = () => setTop(vv?.offsetTop ?? 0);
    document.addEventListener('focusin', onIn);
    document.addEventListener('focusout', onOut);
    vv?.addEventListener('resize', onView);
    vv?.addEventListener('scroll', onView);
    return () => {
      document.removeEventListener('focusin', onIn);
      document.removeEventListener('focusout', onOut);
      vv?.removeEventListener('resize', onView);
      vv?.removeEventListener('scroll', onView);
    };
  }, []);
  if (!typing || !matchMedia('(pointer: coarse)').matches) return null;
  return (
    <button
      type="button"
      className="keyboard-done"
      aria-label="Done"
      style={{ transform: `translateY(${top}px)` }}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => (document.activeElement as HTMLElement | null)?.blur()}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5 12.5l4.5 4.5L19 7.5" />
      </svg>
    </button>
  );
}

/** The ⋯ button at the top right: settings and sign out. */
function OverflowMenu({ onlyMine, onOnlyMine }: { onlyMine: boolean; onOnlyMine: (on: boolean) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);
  return (
    <div className="overflow" ref={ref}>
      <button type="button" className="overflow-button" aria-label="Menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="5" cy="12" r="2.2" />
          <circle cx="12" cy="12" r="2.2" />
          <circle cx="19" cy="12" r="2.2" />
        </svg>
      </button>
      {open && (
        <div className="overflow-menu" role="menu">
          <div className="overflow-heading">Settings</div>
          <label className="overflow-item">
            <span>Only show items I added</span>
            <input type="checkbox" role="switch" checked={onlyMine} onChange={(e) => onOnlyMine(e.currentTarget.checked)} />
          </label>
          <hr />
          <button type="button" className="overflow-item" role="menuitem" onClick={() => void logOut()}>
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}

function useActiveBoard(boards: Board[]): [Board | null, (b: Board | string) => void] {
  const [key, setKey] = useState(() => localStorage.getItem('todo-board') ?? `shared:${DEFAULT_BOARD}`);
  const select = (b: Board | string) => {
    const k = typeof b === 'string' ? b : boardKey(b);
    localStorage.setItem('todo-board', k);
    setKey(k);
  };
  return [boards.find((b) => boardKey(b) === key) ?? boards[0] ?? null, select];
}

export function Corkboard() {
  useCorkPage();
  const { boards, sections, items, loading, error } = useBoardData();
  const photos = useProfiles();
  const prefs = usePrefs();
  const mine = myEmail();
  const now = useNow((t) => nextMoveOff(items, t));
  // Tabs in this person's own order; colours stay tied to the shared order, so they don't jump.
  const tabs = useMemo(() => inOrder(boards, prefs.boardOrder, boardKey), [boards, prefs.boardOrder]);
  const colorOf = (b: Board) => b.color ?? TAB_COLORS[Math.max(0, boards.indexOf(b)) % TAB_COLORS.length];
  const [active, select] = useActiveBoard(tabs);
  const [adding, setAdding] = useState(false);
  const latest = useRef({ boards, sections, items, active });
  latest.current = { boards, sections, items, active };
  const seeded = useRef(false);

  useEffect(() => {
    if (DEMO || loading || seeded.current) return;
    seeded.current = true;
    runSeeds(sections.filter((s) => s.scope === 'shared')).catch((err) => console.error('Import failed', err));
  }, [loading, sections]);

  const actions = useMemo<Actions>(() => {
    const itemsOf = (section: Section) => latest.current.items.filter((i) => i.sectionId === section.id && i.scope === section.scope);
    return {
      setState: (item, state) => api.setItemState(item, state),
      addItem: (section, text, order) => api.addItem(section, text, itemsOf(section), order),
      editItem: (item, text) => api.editItem(item, text),
      deleteItem: (item) => api.deleteItem(item),
      renameSection: (section, title) => api.updateSection(section, { title }),
      recolorSection: (section, paper) => api.updateSection(section, { paper }),
      deleteSection: (section) => {
        const count = itemsOf(section).length;
        const ok = count === 0 || window.confirm(`Take down "${section.title}" and its ${count} item${count === 1 ? '' : 's'}?`);
        if (ok) api.deleteSection(section, latest.current.items);
        return ok;
      },
      addSection: (title) => {
        const board = latest.current.active;
        if (!board) return;
        const onBoard = latest.current.sections.filter((s) => s.boardId === board.id && s.scope === board.scope);
        api.addSection(title, PASTELS[onBoard.length % PASTELS.length], latest.current.sections, board);
      },
      move: (board, from, to) => api.moveItem(board, from, to),
    };
  }, []);

  const renameBoard = (board: Board, title: string) => {
    if (title) {
      if (title !== board.title) api.renameBoard(board, title);
      return;
    }
    // An empty name takes the board down (but the first board always stays).
    if (board.id === DEFAULT_BOARD && board.scope === 'shared') return;
    const count = sections.filter((s) => s.boardId === board.id && s.scope === board.scope).length;
    const ok = count === 0 || window.confirm(`Take down the "${board.title}" board and its ${count} card${count === 1 ? '' : 's'}?`);
    if (!ok) return;
    api.deleteBoard(board, sections, items);
    select(`shared:${DEFAULT_BOARD}`);
  };

  const index = active ? boards.findIndex((b) => boardKey(b) === boardKey(active)) : 0;
  const cards = useMemo(() => {
    if (!active) return [];
    // Default paper colours follow the shared order (rank), so reordering doesn't recolour cards.
    const onBoard = sections.filter((s) => s.boardId === active.id && s.scope === active.scope).map((section, rank) => ({ section, rank }));
    return inOrder(onBoard, prefs.cardOrder?.[boardKey(active)], (c) => boardKey(c.section)).flatMap(({ section, rank }) => {
      let own = items.filter((i) => i.sectionId === section.id && i.scope === section.scope);
      if (prefs.onlyMine) {
        own = own.filter((i) => i.createdBy === mine);
        if (!own.length && section.createdBy !== mine) return [];
      }
      return [{ section, rank, ...partitionItems(own, now) }];
    });
  }, [active, sections, items, now, prefs.cardOrder, prefs.onlyMine, mine]);

  // Tapping a + between cards opens a blank card at that place (an index into the cards shown).
  const [inserting, setInserting] = useState<number | null>(null);
  const insertAt = (at: number) => flushSync(() => setInserting(at));
  const addCardAt = (title: string, at: number) => {
    if (!active) return;
    const key = boardKey(active);
    const before = cards[at - 1]?.section;
    const after = cards[at]?.section;
    const mineOrder = prefs.cardOrder?.[key];
    // Shared order: between its neighbours (at the end if this person keeps their own order).
    const order = mineOrder?.length
      ? undefined
      : before && after
        ? (before.order + after.order) / 2
        : before
          ? before.order + 1
          : after
            ? after.order - 1
            : undefined;
    const paper = PASTELS[sections.filter((s) => s.boardId === active.id && s.scope === active.scope).length % PASTELS.length];
    const id = api.addSection(title, paper, sections, active, order);
    if (mineOrder?.length) {
      const k = `${active.scope}:${id}`;
      const list = mineOrder.filter((x) => x !== k);
      const at2 = after ? list.indexOf(boardKey(after)) : -1;
      list.splice(at2 < 0 ? list.length : at2, 0, k);
      api.savePrefs({ cardOrder: { [key]: list } });
    }
  };

  // Long-press a card's header to drag it to a new place on the board (in this person's order).
  const boardRef = useRef<HTMLDivElement>(null);
  const cardDrag = useListDrag('y', (moved, from, to) => {
    if (!moved || from === to || !active) return;
    const shown = reordered(
      cards.map((c) => boardKey(c.section)),
      from,
      to,
    );
    // Cards hidden by "only mine" keep their places after the ones shown.
    const hidden = (prefs.cardOrder?.[boardKey(active)] ?? []).filter((k) => !shown.includes(k));
    api.savePrefs({ cardOrder: { [boardKey(active)]: [...shown, ...hidden] } });
  });

  const band = adding ? '#d8cfc0' : active ? colorOf(active) : TAB_COLORS[0];
  const panelStyle = {
    '--shade': adding ? SHADES[0] : SHADES[index % SHADES.length],
    '--tab': band,
  } as CSSProperties;

  return (
    <Photos.Provider value={photos}>
      <KeyboardDone />
      {!loading && (
        <Tabs
          onRecolor={(b, c) => api.recolorBoard(b, c)}
          onReorder={(list) => api.savePrefs({ boardOrder: list.map(boardKey) })}
          menu={<OverflowMenu onlyMine={!!prefs.onlyMine} onOnlyMine={(on) => api.savePrefs({ onlyMine: on })} />}
          colorOf={colorOf}
          band={band}
          boards={tabs}
          active={active}
          adding={adding}
          onSelect={(b) => {
            setAdding(false);
            select(b);
          }}
          onRename={renameBoard}
          onAdd={() => setAdding(true)}
        />
      )}
      <main className="board-panel" style={panelStyle}>
        <div ref={boardRef} className={`board${cardDrag.drag ? ' reordering' : ''}`} key={adding ? 'new' : active ? boardKey(active) : ''}>
          {error && <p className="cork-status">Couldn't load the list: {error}</p>}
          {adding ? (
            <NewBoardForm
              onCancel={() => setAdding(false)}
              onCreate={(title, scope) => {
                const id = api.addBoard(title, scope, boards);
                setAdding(false);
                select(`${scope}:${id}`);
              }}
            />
          ) : (
            !loading && (
              <>
                {cards.length === 0 && inserting === null && <InsertButton where="alone" onClick={() => insertAt(0)} />}
                {cards.map((card, i) => (
                  <Fragment key={boardKey(card.section)}>
                    {inserting === i && <NewCard onAdd={(t) => addCardAt(t, i)} onDone={() => setInserting(null)} />}
                    <Card
                      data={card}
                      index={card.rank}
                      actions={actions}
                      shift={cardDrag.offset(i)}
                      lifted={cardDrag.drag?.from === i}
                      onHold={(startY, capture) => {
                        (document.activeElement as HTMLElement | null)?.blur();
                        cardDrag.begin([...boardRef.current!.querySelectorAll<HTMLElement>(':scope > .card')], i, startY, capture);
                      }}
                      firstCard={i === 0}
                      onInsert={inserting === null && !cardDrag.drag ? (where) => insertAt(i + where) : undefined}
                    />
                  </Fragment>
                ))}
                {inserting !== null && inserting >= cards.length && <NewCard onAdd={(t) => addCardAt(t, cards.length)} onDone={() => setInserting(null)} />}
              </>
            )
          )}
        </div>
      </main>
    </Photos.Provider>
  );
}

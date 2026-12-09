import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { CARD, HAND, PASTELS, canvas, corkCanvas, drawNewspaper, drawScrap } from './corkboard/draw';
import { PIN_COLORS, PIN_HOLE, PIN_SIZE, pinImage } from './corkboard/pins';
import { demoApi, useDemoBoard } from './demo';
import { logOut } from './firebase';
import { nextMoveOff, partitionItems, type Item, type Section } from './model';
import { runSeeds } from './seed';
import * as store from './store';
import type { ItemState } from './store';

const DEMO = import.meta.env.DEV && new URLSearchParams(location.search).has('demo');
const api = DEMO ? demoApi : store;
const useBoardData = DEMO ? useDemoBoard : store.useBoard;
const DPR = Math.min(window.devicePixelRatio || 1, 2);
const LONG_PRESS_MS = 300;
const FLIP_MS = 1440;

interface Actions {
  setState(item: Item, state: ItemState): void;
  addItem(section: Section, text: string): void;
  editItem(item: Item, text: string): void;
  deleteItem(item: Item): void;
  renameSection(section: Section, title: string): void;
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

const NEWS_FONTS = ['400 12px "Old Standard TT"', 'italic 400 12px "Old Standard TT"', '700 12px "Old Standard TT"', '600 25px "Caveat"'];

/** Resolves once the newspaper and handwriting fonts are ready (or after 2.5s), for drawing on canvases. */
function useFontsReady(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let done = false;
    const finish = () => !done && ((done = true), setReady(true));
    Promise.all(NEWS_FONTS.map((f) => document.fonts.load(f))).then(finish, finish);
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

function useWidth(): number {
  const [w, setW] = useState(() => window.innerWidth);
  useEffect(() => {
    const onResize = () => setW(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return w;
}

let corkUrl = '';
/** Cork board background on the page itself. */
function useCorkPage() {
  useEffect(() => {
    if (!corkUrl) corkUrl = corkCanvas().color.toDataURL('image/jpeg', 0.85);
    document.body.style.setProperty('--cork', `url(${corkUrl})`);
    document.body.classList.add('corkboard');
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#6e4a2c');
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

function Newspaper({ date, width }: { date: Date; width: number }) {
  const w = Math.min(width * 0.7, 260);
  const h = 92;
  return (
    <div className="news" style={{ width: w, height: h }}>
      <Art w={w} h={h} draw={(ctx) => drawNewspaper(ctx, w, h, date)} />
      <Pin color={PIN_COLORS[0]} x={w / 2} y={12} />
    </div>
  );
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

function ItemRow({
  item,
  actions,
  justChecked,
  onCheck,
  onPressStart,
  style,
  lifted,
}: {
  item: Item;
  actions: Actions;
  justChecked: boolean;
  onCheck: () => void;
  onPressStart: (e: ReactPointerEvent<HTMLButtonElement>) => void;
  style?: CSSProperties;
  lifted: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  // Show changes made elsewhere, unless this line is being edited.
  useLayoutEffect(() => {
    const el = ref.current!;
    if (document.activeElement !== el && el.value !== item.text) el.value = item.text;
    fit(el);
  }, [item.text]);
  useEffect(() => {
    const onResize = () => fit(ref.current);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const commit = () => {
    const el = ref.current!;
    const text = el.value.replace(/\s+/g, ' ').trim();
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
      <textarea
        ref={ref}
        className="line"
        rows={1}
        defaultValue={item.text}
        maxLength={500}
        enterKeyHint="done"
        autoComplete="off"
        onInput={(e) => fit(e.currentTarget)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            e.currentTarget.blur();
          } else if (e.key === 'Escape') {
            e.currentTarget.value = item.text;
            e.currentTarget.blur();
          }
        }}
      />
    </li>
  );
}

/** The blank ruled line under the items: type on it to add one. */
function NewLine({ section, actions }: { section: Section; actions: Actions }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const add = () => {
    const el = ref.current!;
    const text = el.value.replace(/\s+/g, ' ').trim();
    el.value = '';
    fit(el);
    if (text) actions.addItem(section, text);
  };
  return (
    <li className="row">
      <span className="margin" />
      <textarea
        ref={ref}
        className="line"
        rows={1}
        maxLength={500}
        enterKeyHint="done"
        autoComplete="off"
        aria-label={`New item in ${section.title}`}
        onInput={(e) => fit(e.currentTarget)}
        onBlur={add}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          // Keep the keyboard up for the next item.
          if (e.currentTarget.value.trim()) add();
          else e.currentTarget.blur();
        }}
      />
    </li>
  );
}

function TitleField({ section, actions }: { section: Section; actions: Actions }) {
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
      onBlur={(e) => {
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

function Card({ data, index, actions }: { data: CardData; index: number; actions: Actions }) {
  const { section, board, completed } = data;
  const [flipped, setFlipped] = useState(false);
  const [turning, setTurning] = useState(0); // a counter, so each flip restarts the pin's animation
  const [busy, setBusy] = useState(false);
  const [checked, setChecked] = useState<string | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const press = useRef<{ timer: number; fired: boolean } | null>(null);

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
    state.timer = window.setTimeout(() => {
      state.fired = true;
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
      setDrag({ id: board[index].id, from: index, to: index, dy: 0, startY, rows });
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
  const style = { '--paper': PASTELS[index % PASTELS.length], animationDelay: `${index * 90}ms` } as CSSProperties;

  return (
    <section className={`card${busy ? ' turning' : ''}${flipped ? ' flipped' : ''}${drag ? ' dragging' : ''}`} style={style}>
      <div className="sheet">
        <div className={`face front${showFront ? '' : ' off'}`}>
          <TitleField section={section} actions={actions} />
          <ul ref={listRef}>
            {board.map((item, i) => (
              <ItemRow
                key={item.id}
                item={item}
                actions={actions}
                justChecked={checked === item.id}
                lifted={drag?.id === item.id}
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
            ))}
            <NewLine section={section} actions={actions} />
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

function NewCard({ onAdd }: { onAdd: (title: string) => void }) {
  return (
    <div className="new-card">
      <input
        placeholder="+ new card"
        maxLength={200}
        enterKeyHint="done"
        autoComplete="off"
        aria-label="New card title"
        onBlur={(e) => {
          const text = e.currentTarget.value.trim();
          e.currentTarget.value = '';
          if (text) onAdd(text);
        }}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
      <Pin color={PIN_COLORS[1]} x="50%" y={12} />
    </div>
  );
}

/**
 * The signed-out board: just the newspaper date and one pinned scrap (sign in, or switch account
 * when the signed-in account isn't on the list), with any message under it.
 */
export function SignInBoard({ date, label, onTap, message }: { date: Date; label: string; onTap: () => void; message?: string | null }) {
  useCorkPage();
  const width = Math.min(useWidth() - 34, 520);
  return (
    <main className="board">
      <Newspaper date={date} width={width} />
      <Scrap label={label} onClick={onTap} />
      {message && <p className="cork-message">{message}</p>}
    </main>
  );
}

export function Corkboard({ date }: { date: Date }) {
  useCorkPage();
  const width = Math.min(useWidth() - 34, 520);
  const { sections, items, loading, error } = useBoardData();
  const now = useNow((t) => nextMoveOff(items, t));
  const latest = useRef({ sections, items });
  latest.current = { sections, items };
  const seeded = useRef(false);

  useEffect(() => {
    if (DEMO || loading || seeded.current) return;
    seeded.current = true;
    runSeeds(sections).catch((err) => console.error('Import failed', err));
  }, [loading, sections]);

  const actions = useMemo<Actions>(() => {
    const itemsOf = (sectionId: string) => latest.current.items.filter((i) => i.sectionId === sectionId);
    return {
      setState: (item, state) => api.setItemState(item, state),
      addItem: (section, text) => api.addItem(section.id, text, itemsOf(section.id)),
      editItem: (item, text) => api.editItem(item.id, text),
      deleteItem: (item) => api.deleteItem(item.id),
      renameSection: (section, title) => api.updateSection(section.id, { title }),
      deleteSection: (section) => {
        const count = itemsOf(section.id).length;
        const ok =
          count === 0 ||
          window.confirm(`Take down "${section.title}" and its ${count} item${count === 1 ? '' : 's'}?`);
        if (ok) api.deleteSection(section.id, latest.current.items);
        return ok;
      },
      addSection: (title) =>
        api.addSection(title, PASTELS[latest.current.sections.length % PASTELS.length], latest.current.sections),
      move: (board, from, to) => api.moveItem(board, from, to),
    };
  }, []);

  const cards = useMemo(
    () =>
      sections.map((section) => {
        const { board, completed } = partitionItems(
          items.filter((i) => i.sectionId === section.id),
          now,
        );
        return { section, board, completed };
      }),
    [sections, items, now],
  );

  return (
    <main className="board">
      <Newspaper date={date} width={width} />
      {error && <p className="cork-status">Couldn't load the list: {error}</p>}
      {!loading &&
        cards.map((card, i) => <Card key={card.section.id} data={card} index={i} actions={actions} />)}
      {!loading && <NewCard onAdd={actions.addSection} />}
      <Scrap label="Sign out" onClick={() => void logOut()} />
    </main>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { CorkboardScene, type BoardActions, type BoardData } from './corkboard/scene';
import { PASTELS } from './corkboard/draw';
import { demoApi, useDemoBoard } from './demo';
import { logOut } from './firebase';
import { nextMoveOff, partitionItems } from './model';
import { runSeeds } from './seed';
import * as store from './store';

const DEMO = import.meta.env.DEV && new URLSearchParams(location.search).has('demo');
const api = DEMO ? demoApi : store;
const useBoardData = DEMO ? useDemoBoard : store.useBoard;

const FONTS = [
  '500 27px "Caveat"',
  '600 27px "Caveat"',
  '700 31px "Caveat"',
  '400 12px "Old Standard TT"',
  'italic 400 12px "Old Standard TT"',
  '700 12px "Old Standard TT"',
  '400 40px "UnifrakturMaguntia"',
];

/** Resolves once the handwriting and newspaper fonts are ready (or after 2.5s, whichever is first). */
function useFontsReady(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let done = false;
    const finish = () => !done && ((done = true), setReady(true));
    Promise.all(FONTS.map((f) => document.fonts.load(f))).then(finish, finish);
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

/** Mounts the corkboard scene once the fonts are ready, and feeds it `data` whenever it changes. */
function useCorkScene(makeActions: () => BoardActions, data: BoardData | null) {
  const fontsReady = useFontsReady();
  const hostRef = useRef<HTMLDivElement>(null);
  const spacerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<CorkboardScene | null>(null);
  const makeActionsRef = useRef(makeActions);
  makeActionsRef.current = makeActions;

  useEffect(() => {
    document.body.classList.add('corkboard');
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#6e4a2c');
    return () => document.body.classList.remove('corkboard');
  }, []);

  useEffect(() => {
    if (!fontsReady) return;
    const scene = new CorkboardScene(hostRef.current!, spacerRef.current!, makeActionsRef.current());
    sceneRef.current = scene;
    return () => {
      scene.dispose();
      sceneRef.current = null;
    };
  }, [fontsReady]);

  useEffect(() => {
    if (data && fontsReady) sceneRef.current?.setData(data);
  }, [data, fontsReady]);

  return { hostRef, spacerRef };
}

const noop = () => {};

/**
 * The signed-out board: just the newspaper date and one pinned scrap (sign in, or switch account
 * when the signed-in account isn't on the list), with any message under it.
 */
export function SignInBoard({ date, label, onTap, message }: { date: Date; label: string; onTap: () => void; message?: string | null }) {
  const tap = useRef(onTap);
  tap.current = onTap;
  const data = useMemo<BoardData>(() => ({ date, cards: [], bottomLabel: label, showAddCard: false }), [date, label]);
  const { hostRef, spacerRef } = useCorkScene(
    () => ({
      setDone: noop,
      addItem: noop,
      editItem: noop,
      deleteItem: noop,
      renameSection: noop,
      deleteSection: noop,
      addSection: noop,
      move: noop,
      signOut: () => tap.current(),
    }),
    data,
  );
  return (
    <>
      <div className="cork-canvas" ref={hostRef} />
      <div className="cork-light" />
      <div className="cork-spacer" ref={spacerRef} />
      {message && <p className="cork-message">{message}</p>}
    </>
  );
}

export function Corkboard({ date }: { date: Date }) {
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

  const makeActions = (): BoardActions => {
    const itemsOf = (sectionId: string) => latest.current.items.filter((i) => i.sectionId === sectionId);
    const actions: BoardActions = {
      setDone: (item, done) => api.setItemDone(item.id, done),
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
      signOut: () => void logOut(),
    };
    return actions;
  };

  const data = useMemo(
    () => ({
      date,
      cards: sections.map((section) => {
        const { board, completed } = partitionItems(
          items.filter((i) => i.sectionId === section.id),
          now,
        );
        return { section, board, completed };
      }),
    }),
    [date, sections, items, now],
  );

  const { hostRef, spacerRef } = useCorkScene(makeActions, loading ? null : data);

  return (
    <>
      <div className="cork-canvas" ref={hostRef} />
      <div className="cork-light" />
      <div className="cork-spacer" ref={spacerRef} />
      {error && <p className="cork-status">Couldn't load the list: {error}</p>}
    </>
  );
}

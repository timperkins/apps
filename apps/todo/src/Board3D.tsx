import { useEffect, useMemo, useRef, useState } from 'react';
import { SECTION_COLORS } from './config';
import { demoApi, useDemoBoard } from './demo';
import { logOut } from './firebase';
import { nextMoveOff, partitionItems, type Item } from './model';
import { runSeeds } from './seed';
import * as store from './store';
import { BoardEngine, type BoardActions } from './three/engine';
import { ACTIVE_THEME, THEMES } from './three/index';
import { Sheet } from './three/sheet';

const DEMO = import.meta.env.DEV && new URLSearchParams(location.search).has('demo');
const api = DEMO ? demoApi : store;
const useBoardData = DEMO ? useDemoBoard : store.useBoard;

// ?theme=paper (etc.) previews another design without a new build.
const themeId = new URLSearchParams(location.search).get('theme') ?? ACTIVE_THEME;
const theme = THEMES[themeId] ?? THEMES[ACTIVE_THEME];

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

export function Board3D({ date }: { date: string }) {
  const { sections, items, loading, error } = useBoardData();
  const now = useNow((t) => nextMoveOff(items, t));
  const hostRef = useRef<HTMLDivElement>(null);
  const spacerRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<BoardEngine | null>(null);
  const latest = useRef({ sections, items });
  latest.current = { sections, items };
  const seeded = useRef(false);

  useEffect(() => {
    if (DEMO || loading || seeded.current) return;
    seeded.current = true;
    runSeeds(sections).catch((err) => console.error('Import failed', err));
  }, [loading, sections]);

  useEffect(() => {
    document.body.style.background = theme.pageBg;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme.pageBg);
    document.body.classList.add('board3d');
    const sheet = new Sheet(document.body);
    const itemsOf = (sectionId: string) => latest.current.items.filter((i) => i.sectionId === sectionId);
    const actions: BoardActions = {
      toggle: (item) => api.setItemDone(item.id, !item.done),
      editItem: (item: Item) =>
        sheet.open({
          title: 'Edit item',
          value: item.text,
          onSubmit: (text) => {
            if (text !== item.text) api.editItem(item.id, text);
          },
          onDelete: () => api.deleteItem(item.id),
        }),
      addItem: (section) =>
        sheet.open({
          title: `Add to ${section.title}`,
          placeholder: 'Add an item',
          submitOnDismiss: true,
          onSubmit: (text) => {
            api.addItem(section.id, text, itemsOf(section.id));
            return true;
          },
        }),
      editSection: (section) =>
        sheet.open({
          title: 'Section',
          value: section.title,
          color: section.color,
          onSubmit: (title, color) => api.updateSection(section.id, { title, color }),
          deleteLabel: 'Delete section',
          onDelete: () => {
            const count = itemsOf(section.id).length;
            const ok = window.confirm(
              count ? `Delete "${section.title}" and its ${count} item${count === 1 ? '' : 's'}?` : `Delete "${section.title}"?`,
            );
            if (ok) api.deleteSection(section.id, latest.current.items);
          },
        }),
      addSection: () =>
        sheet.open({
          title: 'New section',
          placeholder: 'Section title',
          color: SECTION_COLORS[latest.current.sections.length % SECTION_COLORS.length],
          onSubmit: (title, color) => api.addSection(title, color!, latest.current.sections),
        }),
      signOut: () => void logOut(),
      move: (_sectionId, board, from, to) => api.moveItem(board, from, to),
    };
    const engine = new BoardEngine(hostRef.current!, spacerRef.current!, theme, actions);
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
      document.body.classList.remove('board3d');
    };
  }, []);

  const data = useMemo(() => {
    return {
      date,
      sections: sections.map((section) => {
        const { board, completed } = partitionItems(
          items.filter((i) => i.sectionId === section.id),
          now,
        );
        return { section, board, completed };
      }),
    };
  }, [date, sections, items, now]);

  useEffect(() => {
    if (!loading) engineRef.current?.setData(data);
  }, [data, loading]);

  return (
    <>
      <div className="board3d-canvas" ref={hostRef} />
      <div className="board3d-spacer" ref={spacerRef} />
      {(loading || error) && <p className="board3d-status">{error ? `Couldn't load the list: ${error}` : 'Loading…'}</p>}
    </>
  );
}
